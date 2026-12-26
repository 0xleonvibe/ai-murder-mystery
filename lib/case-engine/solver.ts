// Offline proof that a case can be finished, and that nothing in it can be lost for good. It plays the case as a set
// closure ("do everything that is possible until nothing new happens") and deliberately does NOT use the reducer:
// the engine tests play the same cases through the reducer and compare, so each checks the other.
// Messages contain ids and numbers only.

import type { Act, CaseFile, Condition, Gains, Id } from '@/types/case';

import { gainIds, holds, indexCase, sceneOpen } from './rules.ts';
import type { CaseIndex } from './rules.ts';
import type { Issue } from './schema.ts';

export interface SolveReport {
  issues: Issue[];
  /** Waves of play: how many new actions open up after each round of doing everything available. */
  waves: { act1: number[]; act2: number[] };
  /** Share of all cards in hand when the gates can first open. */
  held: { act1: number; end: number; total: number };
}

/** One thing that can be done in a case. */
export interface Step {
  id: Id;
  /** Where: a scene, a person, or a card that is held by then. */
  at: Id;
  requires?: Condition;
  act: Act;
  /** Extra preconditions besides `requires`. */
  ready: (has: (id: Id) => boolean, act: Act) => boolean;
  gives: Id[];
}

const withoutNone = (condition: Condition | undefined): Condition | undefined => {
  if (!condition) return undefined;
  const rest: Condition = { ...condition };
  delete rest.none;
  return rest;
};

/** Everything that can be done, and what each thing gives. */
export function stepsOf(index: CaseIndex): Step[] {
  const { file } = index;
  const steps: Step[] = [];
  const add = (id: Id, at: Id, item: { requires?: Condition; act?: Act }, gives: Gains | undefined, ready: Step['ready'], own = true): void => {
    steps.push({ id, at, requires: item.requires, act: item.act ?? 1, ready, gives: [...(own ? [id] : []), ...gainIds(gives)] });
  };
  for (const person of file.characters) add(person.id, person.homeSceneId, {}, undefined, () => true);
  for (const scene of file.scenes) {
    add(scene.id, scene.id, { act: scene.act }, undefined, (has, act) => sceneOpen(index, scene, has, act));
    for (const hotspot of scene.hotspots) add(hotspot.id, scene.id, hotspot, hotspot.gives, has => has(scene.id));
  }
  for (const evidence of file.evidence) for (const point of evidence.examine ?? []) add(point.id, evidence.id, {}, point.gives, has => has(evidence.id));
  for (const topic of file.topics) add(topic.id, topic.characterId, topic, topic.gives, has => has(topic.characterId));
  file.reactions.forEach((reaction, i) => add(`reactions.${i}`, reaction.characterId, reaction, reaction.gives, has => has(reaction.cardId), false));
  for (const item of file.contradictions) add(item.id, item.characterId, item, item.gives, has => has(item.statementId) && item.cardIds.some(has));
  for (const item of file.deductions) add(item.fact.id, item.proofs[0][0], item, undefined, has => item.proofs.some(proof => proof.every(has)));
  return steps;
}

/** Everything obtainable from `start` in `act`, plus the size of each wave of newly possible steps. */
function closure(steps: Step[], start: Set<Id>, act: Act): { held: Set<Id>; waves: number[]; open: Step[] } {
  const held = new Set(start);
  const waves: number[] = [];
  let open = steps;
  for (;;) {
    const has = (id: Id): boolean => held.has(id);
    // `none` is ignored: the validator only allows it on content that gives nothing and that nothing depends on, so
    // everything else only ever opens up and "do whatever is possible" proves that every order of play works.
    const now = open.filter(step => act >= step.act && holds(withoutNone(step.requires), has, act) && step.ready(has, act));
    if (!now.length) return { held, waves, open };
    waves.push(now.length);
    open = open.filter(step => !now.includes(step));
    for (const step of now) for (const id of step.gives) held.add(id);
  }
}

const gateOpen = (gate: { of: Id[]; need: number }, held: Set<Id>): boolean => gate.of.filter(id => held.has(id)).length >= gate.need;

export function solveCase(file: CaseFile): SolveReport {
  const issues: Issue[] = [];
  const error = (code: string, at: string, message: string): void => { issues.push({ level: 'error', code, at, message }); };
  const warn = (code: string, at: string, message: string): void => { issues.push({ level: 'warning', code, at, message }); };
  const index = indexCase(file);
  const steps = stepsOf(index);
  const cards = [...index.evidence.keys(), ...index.statements.keys(), ...index.facts.keys()];
  const countCards = (held: Set<Id>): number => cards.filter(id => held.has(id)).length;

  const play = () => {
    const first = closure(steps, new Set(gainIds(file.prologue.gives)), 1);
    if (!file.interlude || !file.gates.act1) return { first, second: undefined, last: first.held, reached: true };
    if (!gateOpen(file.gates.act1, first.held)) return { first, second: undefined, last: first.held, reached: false };
    const second = closure(first.open, new Set([...first.held, ...gainIds(file.interlude.gives)]), 2);
    return { first, second, last: second.held, reached: true };
  };

  const full = play();
  if (!full.reached) error('act1_stuck', 'gates.act1', `only ${file.gates.act1!.of.filter(id => full.first.held.has(id)).length} of the ${file.gates.act1!.need} needed ids can be reached in act 1`);
  if (full.reached && !gateOpen(file.gates.accuse, full.last)) error('accuse_stuck', 'gates.accuse', `only ${file.gates.accuse.of.filter(id => full.last.has(id)).length} of the ${file.gates.accuse.need} needed ids can be reached`);

  if (full.reached) {
    const unreachable = steps.filter(step => step.gives.some(id => !full.last.has(id)) || (!step.gives.length && !step.ready(id => full.last.has(id), 2)));
    for (const step of unreachable) error('unreachable', step.id, 'can never be done');
    for (const id of cards) if (!full.last.has(id) && !unreachable.some(step => step.gives.includes(id))) error('unreachable', id, 'can never be obtained');
    for (const round of file.showdown.rounds) if (!round.cardIds.some(id => full.last.has(id))) error('showdown_stuck', round.id, 'no accepted card can be obtained');
  }

  // Pacing. Numbers only: a flat start, or a single remaining thread, is what players feel as "stuck".
  const act1 = full.first.waves;
  const act2 = full.second?.waves ?? [];
  const steps1 = steps.filter(step => step.act === 1 && step.gives.every(id => full.first.held.has(id)));
  if (file.gates.act1) {
    const share = steps1.length / steps.length;
    if (share < 0.4 || share > 0.75) warn('pacing', 'gates.act1', `${Math.round(share * 100)}% of the case is playable in act 1, aim for 45–70%`);
    const slack = file.gates.act1.of.filter(id => full.first.held.has(id)).length - file.gates.act1.need;
    if (slack < 1) warn('gate_tight', 'gates.act1', 'every listed id is mandatory: list more ids than needed');
  }
  if (file.theme !== 'tutorial') for (const [name, waves] of [['act1', act1], ['act2', act2]] as const) if (waves.length < 4) warn('pacing', name, `only ${waves.length} waves deep, discoveries hardly build on each other`);

  return { issues, waves: { act1, act2 }, held: { act1: countCards(full.first.held), end: countCards(full.last), total: cards.length } };
}
