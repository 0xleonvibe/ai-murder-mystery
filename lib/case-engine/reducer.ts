// The rules of detective mode (docs/design/GDD.md, R1–R19) as one pure function. Time and randomness come from the
// context, the input state is never modified, and repeating an action never pays or punishes twice (R19).

import type {
  ActionError, ActionOutcome, CaseAction, CaseFile, CaseLogEntry, CaseState, DialogueLine, Gains, Id, ThreadEntry,
} from '@/types/case';

import { REMARKS, someFit } from './assistant-lines.ts';
import { cardTitle, cardView } from './cards.ts';
import { giveHint } from './hints.ts';
import {
  accusationKey, closestProof, gainIds, indexCase, isAvailable, isCard, matchesProof, openToken, optionKey, pairKey, reactionKey, sceneListed, sceneOpen,
} from './rules.ts';
import type { CaseIndex } from './rules.ts';
import { dueTip } from './tips.ts';
import {
  HINT_PRICE, MAX_CREDIBILITY, RECOVERED_CREDIBILITY, SHOWDOWN_LIVES, actOf, countTime, gateProgress, hasIn, investigationStage, isInvestigating, pushLog,
  stageAfter, unlock,
} from './state.ts';

export interface ActionContext {
  now: number;
  byPublicId: string;
  isHost: boolean;
  random: () => number;
  newId: () => string;
}

export type ActionResult =
  | { ok: true; state: CaseState; outcome: ActionOutcome }
  | { ok: false; error: ActionError };

class Refused extends Error {
  readonly code: ActionError['code'];
  constructor(code: ActionError['code'], message: string) {
    super(message);
    this.code = code;
  }
}
const refuse = (code: ActionError['code'], message: string): never => { throw new Refused(code, message); };

/** More than anybody is asked in a normal game. Statements are stored as cards, so trimming old lines never loses testimony. */
const THREAD_LIMIT = 120;

const HOST_ONLY: ReadonlySet<CaseAction['type']> = new Set(['begin', 'advance', 'accuse', 'withdraw', 'retry', 'reveal']);

export function applyAction(file: CaseFile, state: CaseState, action: CaseAction, ctx: ActionContext): ActionResult {
  try {
    if (HOST_ONLY.has(action.type) && !ctx.isHost) refuse('host_only', '这一步由房主决定。');
    const turn = new Turn(file, structuredClone(state), ctx);
    const outcome = turn.run(action);
    turn.tip(outcome);
    countTime(turn.state, ctx.now);
    return { ok: true, state: turn.state, outcome };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, error: { error: error.message, code: error.code } };
    throw error;
  }
}

class Turn {
  readonly state: CaseState;
  private readonly file: CaseFile;
  private readonly ctx: ActionContext;
  private readonly index: CaseIndex;
  private openingScenes = false;
  private readonly outcome: ActionOutcome = { result: 'ok', lines: [], gained: [], unlockedScenes: [] };

  constructor(file: CaseFile, state: CaseState, ctx: ActionContext) {
    this.file = file;
    this.state = state;
    this.ctx = ctx;
    this.index = indexCase(file);
  }

  run(action: CaseAction): ActionOutcome {
    switch (action.type) {
      case 'begin': return this.begin();
      case 'advance': return this.advance(action.from);
      case 'visit': return this.visit(action.sceneId);
      case 'inspect': return this.inspect(action.hotspotId);
      case 'examine': return this.examine(action.pointId);
      case 'meet': return this.meet(action.characterId);
      case 'ask': return this.ask(action.topicId);
      case 'show': return this.show(action.characterId, action.cardId);
      case 'confront': return this.confront(action.characterId, action.statementId, action.cardId);
      case 'link': return this.link(action.deductionId, action.cardIds);
      case 'conclude': return this.conclude(action.deductionId, action.optionId);
      case 'hint': return this.hint(action.about);
      case 'accuse': return this.accuse(action.culpritId, action.methodId, action.motiveId);
      case 'withdraw': return this.withdraw();
      case 'refute': return this.refute(action.roundId, action.cardId);
      case 'retry': return this.retry();
      case 'reveal': return this.reveal();
      default: return refuse('bad_request', '不认识的操作。');
    }
  }

  /** Adds the assistant's remark when this action was the first of its kind. */
  tip(outcome: ActionOutcome): void {
    const tip = outcome.result === 'noop' ? undefined : dueTip(this.file, this.state);
    if (!tip) return;
    this.state.tipsShown.push(tip.key);
    outcome.tip = tip;
  }

  // ───────── small helpers ─────────

  private get has() { return hasIn(this.state); }
  private get act() { return actOf(this.state, this.file); }

  private noop(lines: DialogueLine[] = []): ActionOutcome {
    return { result: 'noop', lines, gained: [], unlockedScenes: [] };
  }

  private log(kind: CaseLogEntry['kind'], text: string, { cardIds, cost }: Pick<CaseLogEntry, 'cardIds' | 'cost'> = {}): void {
    pushLog(this.state, { id: this.ctx.newId(), kind, text, ...(cardIds ? { cardIds } : {}), ...(cost ? { cost } : {}), byPublicId: this.ctx.byPublicId, at: this.ctx.now });
  }

  private assistant(text: string): DialogueLine {
    return { speaker: this.file.assistant.id, text };
  }

  private requireInvestigation(): void {
    if (!isInvestigating(this.state.stage)) refuse('wrong_stage', '现在不是调查的时候。');
  }

  private requireHeld(cardId: Id): void {
    if (!isCard(this.index, cardId) || !this.has(cardId)) refuse('not_available', '你手里没有这张卡。');
  }

  private requireMet(characterId: Id): void {
    if (!this.index.characters.has(characterId)) refuse('not_available', '找不到这个人。');
    if (!this.has(characterId)) refuse('not_available', '你们还没打过照面。');
  }

  /** Records a wrong or one-off attempt; false when it was already made, so that it is never punished twice. */
  private firstTry(key: string): boolean {
    if (this.state.tried.includes(key)) return false;
    this.state.tried.push(key);
    return true;
  }

  private grant(gains: Gains | undefined): Id[] {
    const cards: Id[] = [];
    for (const id of gainIds(gains)) {
      const sceneId = id.startsWith(openToken('')) ? id.slice(openToken('').length) : undefined;
      if (sceneId) {
        const scene = this.index.scenes.get(sceneId);
        const wasOpen = scene && sceneOpen(this.index, scene, this.has, this.act);
        if (unlock(this.state, id) && scene && !wasOpen) {
          this.outcome.unlockedScenes.push({ id: scene.id, name: scene.name });
          this.log('gain', `可以去「${scene.name}」了`);
        }
      } else if (unlock(this.state, id)) {
        cards.push(id);
      }
    }
    this.receive(cards);
    return cards;
  }

  private receive(cards: Id[]): void {
    for (const id of cards) {
      const card = cardView(this.index, this.state, id);
      if (!card) continue;
      this.outcome.gained.push(card);
      const what = card.kind === 'evidence' ? '证物' : card.kind === 'statement' ? '证词' : '结论';
      this.log(card.kind === 'fact' ? 'deduce' : 'gain', `${what}：${card.title}`, { cardIds: [id] });
    }
    if (cards.length && this.state.credibility === 0) this.state.credibility = RECOVERED_CREDIBILITY;
  }

  /** Scenes whose lock is satisfied by what was just learned are announced like any other gain. */
  private announceScenes(before: Set<Id>): void {
    for (const scene of this.file.scenes) {
      if (before.has(scene.id) || !sceneOpen(this.index, scene, this.has, this.act)) continue;
      if (this.outcome.unlockedScenes.some(entry => entry.id === scene.id)) continue;
      this.outcome.unlockedScenes.push({ id: scene.id, name: scene.name });
      this.log('gain', `可以去「${scene.name}」了`);
    }
  }

  private openScenes(): Set<Id> {
    return new Set(this.file.scenes.filter(scene => sceneOpen(this.index, scene, this.has, this.act)).map(scene => scene.id));
  }

  /** Runs a step that may hand things out, and reports every scene it opened. */
  private rewarding(step: () => void): ActionOutcome {
    const before = this.openScenes();
    step();
    // The places open from the start are simply there; only later ones are news.
    if (!this.openingScenes) this.announceScenes(before);
    return this.outcome;
  }

  private record(characterId: Id, lines: DialogueLine[], cardIds?: Id[]): void {
    const thread = (this.state.threads[characterId] ??= []);
    lines.forEach((line, i) => {
      const entry: ThreadEntry = { id: this.ctx.newId(), speaker: line.speaker, text: line.text, at: this.ctx.now };
      if (line.emotion) entry.emotion = line.emotion;
      if (line.speaker === 'detective') entry.byPublicId = this.ctx.byPublicId;
      // A statement belongs to the line it was taken down from; everything else is listed under the last line.
      const taken = line.records && cardIds?.includes(line.records) ? [line.records] : [];
      const rest = i === lines.length - 1 ? (cardIds ?? []).filter(id => !lines.some(other => other.records === id)) : [];
      if (taken.length || rest.length) entry.cardIds = [...taken, ...rest];
      thread.push(entry);
    });
    if (thread.length > THREAD_LIMIT) thread.splice(0, thread.length - THREAD_LIMIT);
  }

  private enter(stage: CaseState['stage'], text: string): void {
    this.state.stage = stage;
    this.outcome.effect = 'stage';
    this.log('stage', text);
  }

  // ───────── flow ─────────

  private begin(): ActionOutcome {
    if (this.state.stage === 'prologue') return this.noop();
    if (this.state.stage !== 'briefing') refuse('wrong_stage', '案件已经开始了。');
    this.state.clock = { worked: 0, at: this.ctx.now };
    this.enter('prologue', '案件开始');
    return this.outcome;
  }

  private advance(from: CaseState['stage']): ActionOutcome {
    // A second tap, or a second device, still believes in the old stage: ignore it instead of skipping a stage.
    if (from !== this.state.stage) return this.noop();
    return this.rewarding(() => {
      switch (this.state.stage) {
        case 'prologue':
          this.enter('act1', '开始调查');
          this.grant(this.file.prologue.gives);
          this.openingScenes = true;
          return;
        case 'interlude':
          this.enter('act2', '第二幕');
          this.grant(this.file.interlude?.gives);
          return;
        case 'act1':
        case 'act2':
          if (!gateProgress(this.file, this.state).open) refuse('gate_closed', '线索还不够，先别急着往下走。');
          if (stageAfter(this.state.stage, this.file) === 'interlude') this.enter('interlude', '出事了');
          else this.enter('accusation', '准备结案');
          return;
        default:
          refuse('wrong_stage', '现在不能这么做。');
      }
    });
  }

  // ───────── investigating ─────────

  private visit(sceneId: Id): ActionOutcome {
    this.requireInvestigation();
    const scene = this.index.scenes.get(sceneId);
    if (!scene || !sceneListed(scene, this.act)) return refuse('not_available', '没有这个地方。');
    if (!sceneOpen(this.index, scene, this.has, this.act)) return refuse('not_available', scene.lockedHint ?? '现在还进不去。');
    const line: DialogueLine = { speaker: 'narrator', text: scene.description };
    if (!unlock(this.state, sceneId)) return this.noop([line]);
    this.outcome.lines.push(line);
    return this.outcome;
  }

  private inspect(hotspotId: Id): ActionOutcome {
    this.requireInvestigation();
    const entry = this.index.hotspots.get(hotspotId);
    if (!entry || !this.has(entry.scene.id) || !isAvailable(entry.hotspot, this.has, this.act)) return refuse('not_available', '那里没有可以看的东西。');
    const line: DialogueLine = { speaker: 'narrator', text: entry.hotspot.text };
    if (this.has(hotspotId)) return this.noop([line]);
    return this.rewarding(() => {
      unlock(this.state, hotspotId);
      this.outcome.lines.push(line);
      this.grant(entry.hotspot.gives);
    });
  }

  private examine(pointId: Id): ActionOutcome {
    this.requireInvestigation();
    const entry = this.index.points.get(pointId);
    if (!entry || !this.has(entry.evidence.id)) return refuse('not_available', '你手里没有这件东西。');
    const line: DialogueLine = { speaker: 'narrator', text: entry.point.text };
    if (this.has(pointId)) return this.noop([line]);
    return this.rewarding(() => {
      unlock(this.state, pointId);
      this.outcome.lines.push(line);
      this.grant(entry.point.gives);
    });
  }

  // ───────── talking ─────────

  private meet(characterId: Id): ActionOutcome {
    this.requireInvestigation();
    const person = this.index.characters.get(characterId);
    if (!person) return refuse('not_available', '找不到这个人。');
    if (!unlock(this.state, characterId)) return this.noop();
    this.outcome.lines.push(...person.greeting);
    this.record(characterId, person.greeting);
    return this.outcome;
  }

  private ask(topicId: Id): ActionOutcome {
    this.requireInvestigation();
    const topic = this.index.topics.get(topicId);
    if (!topic || !this.has(topic.characterId) || !isAvailable(topic, this.has, this.act)) return refuse('not_available', '现在还问不出这个。');
    const lines: DialogueLine[] = [{ speaker: 'detective', text: topic.question }, ...topic.lines];
    if (this.has(topicId)) return this.noop(lines);
    return this.rewarding(() => {
      unlock(this.state, topicId);
      const cards = this.grant(topic.gives);
      this.outcome.lines.push(...lines);
      this.record(topic.characterId, lines, cards);
    });
  }

  private show(characterId: Id, cardId: Id): ActionOutcome {
    this.requireInvestigation();
    this.requireMet(characterId);
    this.requireHeld(cardId);
    const fitting = [...this.file.reactions.entries()].filter(([, entry]) => entry.characterId === characterId && entry.cardId === cardId && isAvailable(entry, this.has, this.act));
    // R7: nothing authored. The caller improvises (or uses a deflection); no penalty, nothing recorded here.
    if (!fitting.length) return { ...this.outcome, result: 'miss' };
    const fresh = fitting.find(([position]) => !this.state.tried.includes(reactionKey(position)));
    if (!fresh) return this.noop(fitting[0][1].lines);
    const [position, reaction] = fresh;
    this.firstTry(reactionKey(position));
    return this.rewarding(() => {
      const cards = this.grant(reaction.gives);
      const shown: DialogueLine = { speaker: 'detective', text: `（出示「${cardTitle(this.index, cardId)}」）` };
      this.outcome.lines.push(...reaction.lines);
      this.record(characterId, [shown], [cardId]);
      this.record(characterId, reaction.lines, cards);
    });
  }

  private confront(characterId: Id, statementId: Id, cardId: Id): ActionOutcome {
    this.requireInvestigation();
    this.requireMet(characterId);
    const statement = this.index.statements.get(statementId);
    if (!statement || statement.characterId !== characterId || !this.has(statementId)) return refuse('not_available', '对方没有说过这句话。');
    this.requireHeld(cardId);
    if (cardId === statementId) refuse('bad_request', '不能用一句话反驳它自己。');
    if (statement.brokenBy && this.has(statement.brokenBy)) return this.noop([this.assistant(REMARKS.alreadyBroken)]);
    if (this.state.credibility <= 0) refuse('no_credibility', '你刚才几次都没说中，没人愿意接话了。先去找点新的东西。');

    const claim: DialogueLine = { speaker: 'detective', text: `你说「${statement.text}」——那「${cardTitle(this.index, cardId)}」怎么解释？` };
    const hit = this.file.contradictions.find(entry => entry.statementId === statementId && entry.characterId === characterId && entry.cardIds.includes(cardId));
    if (hit && !isAvailable(hit, this.has, this.act)) {
      this.firstTry(pairKey({ statementId, cardId, near: true }));
      this.outcome.result = 'miss';
      this.outcome.lines.push(this.assistant(REMARKS.almost));
      return this.outcome;
    }
    if (hit) {
      return this.rewarding(() => {
        unlock(this.state, hit.id);
        this.state.breaks = { ...this.state.breaks, [statementId]: cardId };
        this.state.credibility = Math.min(MAX_CREDIBILITY, this.state.credibility + 1);
        this.log('break', `拆穿：${statement.text}`, { cardIds: [statementId, cardId] });
        const cards = this.grant(hit.gives);
        this.outcome.lines.push(claim, ...hit.lines);
        this.outcome.effect = 'breakthrough';
        this.record(characterId, [claim], [cardId]);
        this.record(characterId, hit.lines, cards);
      });
    }

    this.outcome.result = 'miss';
    if (!this.firstTry(pairKey({ statementId, cardId }))) return this.noop([this.assistant(REMARKS.triedPair)]);
    const rebuffs = this.index.characters.get(characterId)?.rebuffs ?? [];
    const rebuff = rebuffs[Math.floor(this.ctx.random() * rebuffs.length)];
    this.state.credibility -= 1;
    this.state.counters.misses += 1;
    this.outcome.effect = 'credibility_lost';
    this.outcome.lines.push(claim, ...(rebuff ? [rebuff] : []));
    this.record(characterId, [claim], [cardId]);
    if (rebuff) this.record(characterId, [rebuff]);
    this.log('miss', `没对上：${statement.text}`);
    return this.outcome;
  }

  // ───────── thinking ─────────

  private link(deductionId: Id, cardIds: Id[]): ActionOutcome {
    this.requireInvestigation();
    const deduction = this.index.deductions.get(deductionId);
    if (!deduction || !isAvailable(deduction, this.has, this.act)) return refuse('not_available', '还没想到这个疑问。');
    if (this.has(deduction.fact.id) || this.state.proofs[deductionId]) return this.noop();
    if (!cardIds.length || new Set(cardIds).size !== cardIds.length) refuse('bad_request', '选的卡片不对。');
    for (const id of cardIds) this.requireHeld(id);
    if (matchesProof(deduction, cardIds)) {
      this.state.proofs[deductionId] = cardIds;
      this.outcome.effect = 'linked';
      this.log('link', `连上了：${deduction.question}`);
      return this.outcome;
    }
    const hits = closestProof(deduction, cardIds);
    this.outcome.result = 'miss';
    this.outcome.hits = hits;
    this.outcome.lines.push(this.assistant(hits ? someFit(hits) : REMARKS.noneFit));
    return this.outcome;
  }

  private conclude(deductionId: Id, optionId: string): ActionOutcome {
    this.requireInvestigation();
    const deduction = this.index.deductions.get(deductionId);
    if (!deduction || !isAvailable(deduction, this.has, this.act)) return refuse('not_available', '还没想到这个疑问。');
    if (this.has(deduction.fact.id)) return this.noop();
    if (!this.state.proofs[deductionId]) return refuse('not_available', '先把依据找齐。');
    const option = deduction.options.find(entry => entry.id === optionId);
    if (!option) return refuse('bad_request', '没有这个选项。');
    const feedback = this.assistant(option.feedback);
    if (!option.correct) {
      if (!this.firstTry(optionKey(deductionId, optionId))) return this.noop([feedback]);
      this.state.counters.deductionMisses += 1;
      this.outcome.result = 'miss';
      this.outcome.lines.push(feedback);
      return this.outcome;
    }
    return this.rewarding(() => {
      unlock(this.state, deduction.fact.id);
      this.outcome.lines.push(feedback);
      this.outcome.effect = 'solved';
      this.receive([deduction.fact.id]);
    });
  }

  private hint(about: Id | undefined): ActionOutcome {
    this.requireInvestigation();
    const hint = giveHint(this.file, this.state, about) ?? refuse('not_available', '这个疑问现在给不了提示。');
    this.outcome.lines.push(this.assistant(hint.text));
    this.outcome.effect = 'hint';
    // R9: help always gets a player moving again, even when every remaining card sits behind a confrontation and the
    // last level of this hint was already given.
    const recovered = this.state.credibility === 0;
    if (recovered) this.state.credibility = RECOVERED_CREDIBILITY;
    if (hint.level <= (this.state.hintLevels[hint.key] ?? 0)) return recovered ? this.outcome : { ...this.outcome, result: 'noop' };
    this.state.hintLevels[hint.key] = hint.level;
    if (hint.costs) {
      this.state.counters.hints += 1;
      this.log('hint', '问了助手', { cost: HINT_PRICE });
    }
    return this.outcome;
  }

  // ───────── closing the case ─────────

  private accuse(culpritId: Id, methodId: string, motiveId: string): ActionOutcome {
    const { solution } = this.file;
    const previous = this.state.accusation;
    if (this.state.stage !== 'accusation') {
      if (previous?.culpritId === culpritId && previous.methodId === methodId && previous.motiveId === motiveId) return this.noop();
      refuse('wrong_stage', '还没到结案的时候。');
    }
    const person = this.index.characters.get(culpritId);
    if (!person || !solution.methods.some(entry => entry.id === methodId) || !solution.motives.some(entry => entry.id === motiveId)) refuse('bad_request', '结案陈词没有填完整。');
    this.state.accusation = { culpritId, methodId, motiveId, byPublicId: this.ctx.byPublicId };
    this.state.showdownRound = 0;
    this.state.counters.showdownMisses = 0;
    if (culpritId === solution.culpritId) {
      this.enter('showdown', `指认${person?.name}`);
      this.outcome.lines.push(...this.file.showdown.intro);
    } else {
      this.firstTry(accusationKey(culpritId));
      this.finish('wrong', `指认${person?.name}`);
      this.outcome.lines.push(...(this.file.wrongAccusation[culpritId] ?? []));
    }
    return this.outcome;
  }

  private withdraw(): ActionOutcome {
    if (isInvestigating(this.state.stage)) return this.noop();
    if (this.state.stage !== 'accusation') refuse('wrong_stage', '话已出口，收不回来了。');
    this.enter(investigationStage(this.file), '回去再查查');
    return this.outcome;
  }

  private refute(roundId: Id, cardId: Id): ActionOutcome {
    if (this.state.stage !== 'showdown') return refuse('wrong_stage', '现在不需要反驳。');
    const { rounds, confession } = this.file.showdown;
    const round = rounds[this.state.showdownRound];
    if (round.id !== roundId) return this.noop();
    this.requireHeld(cardId);
    if (round.cardIds.includes(cardId)) {
      this.state.showdownRound += 1;
      this.outcome.effect = 'refuted';
      this.outcome.lines.push(...round.success);
      this.log('break', `驳倒：${round.prompt}`, { cardIds: [cardId] });
      if (this.state.showdownRound === rounds.length) {
        this.outcome.lines.push(...confession);
        this.finish(this.isPerfect() ? 'perfect' : 'solved', '真相大白');
      }
      return this.outcome;
    }
    if (!this.firstTry(`${roundId}+${cardId}`)) return this.noop([this.assistant(REMARKS.triedRefutation)]);
    this.state.counters.showdownMisses += 1;
    this.outcome.result = 'miss';
    this.outcome.effect = 'credibility_lost';
    this.outcome.lines.push(...round.miss);
    this.log('miss', `没能驳倒：${round.prompt}`, { cardIds: [cardId] });
    if (this.state.counters.showdownMisses >= SHOWDOWN_LIVES) this.finish('cold', '对方脱身了');
    return this.outcome;
  }

  /** R15. */
  private isPerfect(): boolean {
    const { accusation, counters } = this.state;
    const { methods, motives } = this.file.solution;
    return methods.some(entry => entry.correct && entry.id === accusation?.methodId)
      && motives.some(entry => entry.correct && entry.id === accusation?.motiveId)
      && counters.showdownMisses <= 1
      && this.file.deductions.every(entry => !entry.core || this.has(entry.fact.id));
  }

  private finish(ending: NonNullable<CaseState['ending']>, text: string): void {
    this.state.ending = ending;
    this.state.truthRevealed = ending === 'perfect' || ending === 'solved';
    const effect = this.outcome.effect;
    this.enter('epilogue', text);
    // The last blow keeps its own effect, the change of stage is visible in the view anyway.
    if (effect) this.outcome.effect = effect;
  }

  private retry(): ActionOutcome {
    if (isInvestigating(this.state.stage) && this.state.retries > 0) return this.noop();
    if (this.state.stage !== 'epilogue' || this.state.truthRevealed) refuse('wrong_stage', '这个案子已经有结果了。');
    this.state.retries += 1;
    this.state.showdownRound = 0;
    this.state.counters.showdownMisses = 0;
    this.state.tried = this.state.tried.filter(key => !this.file.showdown.rounds.some(round => key.startsWith(`${round.id}+`)));
    this.state.credibility = Math.max(this.state.credibility, RECOVERED_CREDIBILITY);
    delete this.state.accusation;
    delete this.state.ending;
    this.enter(investigationStage(this.file), '回到现场');
    return this.outcome;
  }

  private reveal(): ActionOutcome {
    if (this.state.stage !== 'epilogue') refuse('wrong_stage', '案子还没结束。');
    if (this.state.truthRevealed) return this.noop();
    this.state.truthRevealed = true;
    this.outcome.effect = 'stage';
    return this.outcome;
  }
}

/** Stores a question answered outside the script (R19: such lines never produce cards). */
export function recordFreeTalk(
  state: CaseState,
  talk: { characterId: Id; question: string; answer: DialogueLine; cardId?: Id },
  ctx: Pick<ActionContext, 'now' | 'byPublicId' | 'newId'>,
): { state: CaseState; entry: ThreadEntry } {
  const next = structuredClone(state);
  const thread = (next.threads[talk.characterId] ??= []);
  thread.push({ id: ctx.newId(), speaker: 'detective', text: talk.question, byPublicId: ctx.byPublicId, ...(talk.cardId ? { cardIds: [talk.cardId] } : {}), at: ctx.now });
  const entry: ThreadEntry = { id: ctx.newId(), speaker: talk.answer.speaker, text: talk.answer.text, ...(talk.answer.emotion ? { emotion: talk.answer.emotion } : {}), improvised: true, at: ctx.now };
  thread.push(entry);
  if (thread.length > THREAD_LIMIT) thread.splice(0, thread.length - THREAD_LIMIT);
  next.counters.freeQuestions += 1;
  countTime(next, ctx.now);
  return { state: next, entry };
}
