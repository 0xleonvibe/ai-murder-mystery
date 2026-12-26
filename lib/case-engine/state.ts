// Progress of one room, and the small questions everybody asks about it. Pure, no I/O.

import type { Act, CaseFile, CaseStage, CaseState, Condition, Cutscene, Id } from '@/types/case';

import { holds as conditionHolds } from './rules.ts';
import type { Has } from './rules.ts';

export const MAX_CREDIBILITY = 5;
/** R9: what credibility comes back to when a new card arrives while it is spent. */
export const RECOVERED_CREDIBILITY = 2;
/** R14: the showdown is lost on this many misses. */
export const SHOWDOWN_LIVES = 3;
/** R17: what every sentence of the assistant takes off the score. */
export const HINT_PRICE = 2;
const LOG_LIMIT = 100;
/** A longer silence means that the case was laid aside. */
const BREAK_MS = 10 * 60_000;

export function createCaseState(): CaseState {
  return {
    stage: 'briefing', unlocked: [], proofs: {}, tried: [], tipsShown: [], threads: {}, log: [], credibility: MAX_CREDIBILITY,
    counters: { misses: 0, deductionMisses: 0, hints: 0, showdownMisses: 0, freeQuestions: 0 }, hintLevels: {}, showdownRound: 0,
    truthRevealed: false, retries: 0,
  };
}

/** Adds what has passed since the last step to the time spent on the case. */
export function countTime(state: CaseState, now: number): void {
  if (!state.clock) return;
  const { worked, at } = state.clock;
  state.clock = { worked: worked + Math.min(Math.max(0, now - at), BREAK_MS), at: now };
}

/** R1. Everything after the interlude counts as act 2; a single-act case never gets there. */
export function actOf(state: CaseState, file: CaseFile): Act {
  if (state.stage === 'act2') return 2;
  const past: CaseStage[] = ['accusation', 'showdown', 'epilogue'];
  return file.interlude && past.includes(state.stage) ? 2 : 1;
}

/** What is played between the acts, as far as the players have come. The last one may be on right now. */
export function cutscenesSoFar(file: CaseFile, state: CaseState): { stage: 'prologue' | 'interlude'; scene: Cutscene }[] {
  const reached = { prologue: state.stage !== 'briefing', interlude: state.stage === 'interlude' || actOf(state, file) === 2 };
  return (['prologue', 'interlude'] as const).flatMap(stage => {
    const scene = file[stage];
    return scene && reached[stage] ? [{ stage, scene }] : [];
  });
}

/** Where `advance` leads. */
export function stageAfter(stage: CaseStage, file: CaseFile): CaseStage | undefined {
  switch (stage) {
    case 'prologue': return 'act1';
    case 'act1': return file.interlude ? 'interlude' : 'accusation';
    case 'interlude': return 'act2';
    case 'act2': return 'accusation';
    default: return undefined;
  }
}

export function hasIn(state: CaseState): Has {
  const unlocked = new Set(state.unlocked);
  return id => unlocked.has(id);
}

export function holds(condition: Condition | undefined, state: CaseState, file: CaseFile): boolean {
  return conditionHolds(condition, hasIn(state), actOf(state, file));
}

export const isInvestigating = (stage: CaseStage): boolean => stage === 'act1' || stage === 'act2';

/** The stage free investigation goes back to after `withdraw` or `retry`. */
export const investigationStage = (file: CaseFile): 'act1' | 'act2' => (file.interlude ? 'act2' : 'act1');

/**
 * R12. Can the current stage be left? Before accusing, the players must also hold an answer for every round of the
 * showdown, whoever they mean to accuse: otherwise naming the right person could lead into a fight nobody can win.
 */
export function gateProgress(file: CaseFile, state: CaseState): { open: boolean; ratio: number } {
  if (!isInvestigating(state.stage)) return { open: state.stage === 'prologue' || state.stage === 'interlude', ratio: 1 };
  const has = hasIn(state);
  const middle = state.stage === 'act1' ? file.gates.act1 : undefined;
  const gate = middle ?? file.gates.accuse;
  const rounds = middle ? [] : file.showdown.rounds;
  const need = gate.need + rounds.length;
  const reached = Math.min(gate.need, gate.of.filter(has).length) + rounds.filter(round => round.cardIds.some(has)).length;
  return { open: reached >= need, ratio: need ? reached / need : 1 };
}

export function pushLog(state: CaseState, entry: CaseState['log'][number]): void {
  state.log.push(entry);
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

export function unlock(state: CaseState, id: Id): boolean {
  if (state.unlocked.includes(id)) return false;
  state.unlocked.push(id);
  return true;
}
