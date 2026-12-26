// Plays detective mode without a server: used by the engine tests.

import type { ActionError, ActionOutcome, CaseAction, CaseAssets, CaseFile, CaseState, CaseView } from '@/types/case';

import { nextStep } from '../../lib/case-engine/hints.ts';
import { applyAction, createCaseState, hasIn, projectCase } from '../../lib/case-engine/index.ts';
import { reactionKey } from '../../lib/case-engine/rules.ts';
import { miniAssets, miniCase, miniRects } from '../fixtures/mini-case.ts';

/** Deterministic random numbers, so that a failing game can be replayed. */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Game {
  state: CaseState = createCaseState();
  now = 2000;
  readonly file: CaseFile;
  private ids = 0;
  /** Cards already shown and pairs already tried: a player would not keep repeating them. */
  private readonly done = new Set<string>();
  private readonly random: () => number;
  constructor(file: CaseFile = miniCase, seed = 1) { this.file = file; this.random = seeded(seed); }

  /** Also proves that the reducer leaves its input alone. Switched off where many thousand actions are played. */
  checkInput = true;

  try(action: CaseAction, isHost = true): { outcome?: ActionOutcome; error?: ActionError } {
    const before = this.checkInput ? JSON.stringify(this.state) : '';
    const result = applyAction(this.file, this.state, action, { now: this.now, byPublicId: 'p1', isHost, random: this.random, newId: () => `n${(this.ids += 1)}` });
    if (this.checkInput && JSON.stringify(this.state) !== before) throw new Error(`${action.type} modified its input`);
    if (!result.ok) return { error: result.error };
    this.state = result.state;
    if (action.type === 'show' || action.type === 'confront' || action.type === 'refute' || action.type === 'conclude') this.done.add(JSON.stringify(action));
    return { outcome: result.outcome };
  }
  do(action: CaseAction): ActionOutcome {
    const { outcome, error } = this.try(action);
    if (!outcome) throw new Error(`${JSON.stringify(action)} was refused: ${error?.code}`);
    return outcome;
  }
  all(...actions: CaseAction[]): this { for (const action of actions) this.do(action); return this; }
  view(assets: CaseAssets | null = miniAssets): CaseView {
    return projectCase(this.file, this.state, { roomId: 'room-1', code: 'ABCDE', rev: 1, detectives: [], llm: 'offline', rects: miniRects, assets });
  }
  /** Everything the screen offers right now, right or wrong. */
  offered(): CaseAction[] {
    const view = this.view();
    const cards = [...view.evidence, ...view.statements, ...view.facts].map(card => card.id);
    const actions: CaseAction[] = [];
    if (view.canAdvance) actions.push({ type: 'advance', from: view.stage });
    if (view.stage === 'act1' || view.stage === 'act2') {
      for (const scene of view.scenes) {
        if (!scene.locked && !scene.visited) actions.push({ type: 'visit', sceneId: scene.id });
        for (const hotspot of scene.hotspots) if (!hotspot.done) actions.push({ type: 'inspect', hotspotId: hotspot.id });
      }
      for (const item of view.evidence) for (const point of item.points) if (!point.text) actions.push({ type: 'examine', pointId: point.id });
      for (const person of view.suspects) {
        if (!person.met) { actions.push({ type: 'meet', characterId: person.id }); continue; }
        for (const topic of person.topics) if (!topic.done) actions.push({ type: 'ask', topicId: topic.id });
        for (const cardId of cards) actions.push({ type: 'show', characterId: person.id, cardId });
        for (const statement of view.statements.filter(entry => entry.characterId === person.id && !entry.broken)) {
          for (const cardId of cards) if (cardId !== statement.id && view.credibility) actions.push({ type: 'confront', characterId: person.id, statementId: statement.id, cardId });
        }
      }
      for (const question of view.deductions) {
        if (question.status === 'linked') for (const option of question.options ?? []) actions.push({ type: 'conclude', deductionId: question.id, optionId: option.id });
        if (question.status === 'open' && cards.length >= question.slots) {
          const pick = [...cards].sort(() => this.random() - 0.5).slice(0, question.slots);
          const proof = this.file.deductions.find(entry => entry.id === question.id)?.proofs.find(set => set.every(id => cards.includes(id)));
          actions.push({ type: 'link', deductionId: question.id, cardIds: proof && this.random() < 0.5 ? proof : pick });
        }
      }
      if (!view.credibility) actions.push({ type: 'hint' });
    }
    if (view.accusationForm) {
      const { suspects, methods, motives } = view.accusationForm;
      const any = <T>(list: T[]): T => list[Math.floor(this.random() * list.length)];
      actions.push({ type: 'accuse', culpritId: any(suspects).id, methodId: any(methods).id, motiveId: any(motives).id }, { type: 'withdraw' });
    }
    if (view.showdown) for (const cardId of cards) actions.push({ type: 'refute', roundId: view.showdown.roundId, cardId });
    if (view.epilogue && !view.epilogue.truth) actions.push({ type: 'retry' }, { type: 'reveal' });
    const fresh = actions.filter(action => !this.done.has(JSON.stringify(action)));
    return fresh.length ? fresh : actions;
  }
  /** One random tap: first what kind of thing to do, then which one. */
  randomTap(random: () => number): CaseAction | undefined {
    const actions = this.offered();
    const kinds = [...new Set(actions.map(action => action.type))];
    const kind = kinds[Math.floor(random() * kinds.length)];
    const same = actions.filter(action => action.type === kind);
    return same[Math.floor(random() * same.length)];
  }
}

/** What the assistant's advice on the next step comes down to. Following it leads to the accusation. */
export function advised({ file, state }: Game): CaseAction {
  const { key } = nextStep(file, state), has = hasIn(state);
  if (state.stage === 'interlude' || key === 'advance') return { type: 'advance', from: state.stage };
  const lie = file.contradictions.find(({ id }) => id === key);
  if (lie) return confront(lie.characterId, lie.statementId, lie.cardIds.find(has)!);
  const reaction = file.reactions.find((_, i) => reactionKey(i) === key);
  if (reaction) return { type: 'show', characterId: reaction.characterId, cardId: reaction.cardId };
  const question = file.deductions.find(({ id }) => id === key);
  if (question) {
    if (state.proofs[key]) return { type: 'conclude', deductionId: key, optionId: question.options.find(({ correct }) => correct)!.id };
    return { type: 'link', deductionId: key, cardIds: question.proofs.find(proof => proof.every(has))! };
  }
  switch (key.slice(0, 3)) {
    case 'sc_': return visit(key);
    case 'hs_': return inspect(key);
    case 'ex_': return { type: 'examine', pointId: key };
    case 'ch_': return meet(key);
    default: return ask(key);
  }
}

// ───────── the intended solution of the fixture, step by step ─────────

export const start: CaseAction[] = [{ type: 'begin' }, { type: 'advance', from: 'prologue' }];
export const visit = (sceneId: string): CaseAction => ({ type: 'visit', sceneId });
export const inspect = (hotspotId: string): CaseAction => ({ type: 'inspect', hotspotId });
export const meet = (characterId: string): CaseAction => ({ type: 'meet', characterId });
export const ask = (topicId: string): CaseAction => ({ type: 'ask', topicId });
export const confront = (characterId: string, statementId: string, cardId: string): CaseAction => ({ type: 'confront', characterId, statementId, cardId });
export const solve = (deductionId: string, cardIds: string[], optionId: string): CaseAction[] => [{ type: 'link', deductionId, cardIds }, { type: 'conclude', deductionId, optionId }];
export const ACT1: CaseAction[] = [
  ...start, visit('sc_1'), inspect('hs_101'), inspect('hs_102'), visit('sc_2'), inspect('hs_201'), inspect('hs_202'), meet('ch_a'), meet('ch_b'), meet('ch_c'),
  ask('tp_01'), ask('tp_02'), ask('tp_04'), ask('tp_05'), ask('tp_06'), ask('tp_07'), confront('ch_a', 'st_01', 'ev_02'), ask('tp_03'),
  visit('sc_3'), inspect('hs_301'), inspect('hs_303'), { type: 'examine', pointId: 'ex_01' }, { type: 'examine', pointId: 'ex_02' },
  ...solve('dd_01', ['st_02', 'ev_01'], 'b'), ...solve('dd_02', ['fa_01', 'st_08', 'ev_06'], 'a'), confront('ch_b', 'st_04', 'ev_05'), confront('ch_c', 'st_07', 'ev_04'),
];
export const ACT2: CaseAction[] = [
  { type: 'advance', from: 'act1' }, { type: 'advance', from: 'interlude' }, inspect('hs_104'), visit('sc_4'), inspect('hs_401'), ask('tp_08'), ask('tp_09'),
  confront('ch_b', 'st_09', 'ev_07'), ...solve('dd_03', ['ev_08', 'fa_02'], 'c'), { type: 'advance', from: 'act2' },
];
export const RIGHT: CaseAction = { type: 'accuse', culpritId: 'ch_b', methodId: 'c', motiveId: 'a' };
export const WIN: CaseAction[] = [RIGHT, { type: 'refute', roundId: 'sd_1', cardId: 'fa_02' }, { type: 'refute', roundId: 'sd_2', cardId: 'ev_07' }];
