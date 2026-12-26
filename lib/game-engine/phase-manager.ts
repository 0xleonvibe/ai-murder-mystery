// What can be done in which phase of a classic game, and what is said when it begins. The browser uses this as well.

import type { GamePhase, Scenario } from '@/types/game';

import { FLOWS } from './flow.ts';

interface PhaseConfig {
  allowsChat: boolean;
  allowsInvestigation: boolean;
  allowsVoting: boolean;
}

const NOTHING: PhaseConfig = { allowsChat: false, allowsInvestigation: false, allowsVoting: false };
const TALK: PhaseConfig = { ...NOTHING, allowsChat: true };
const SEARCH: PhaseConfig = { ...NOTHING, allowsInvestigation: true };

const PHASE_CONFIGS: Record<GamePhase, PhaseConfig> = {
  LOBBY: NOTHING,
  READING: NOTHING,
  INTRO: TALK,
  DISCUSSION_1: TALK,
  INVESTIGATION_1: SEARCH,
  DISCUSSION_2: TALK,
  INVESTIGATION_2: SEARCH,
  FINAL_DISCUSSION: TALK,
  // Whoever is suspected may still defend themselves.
  VOTING: { ...TALK, allowsVoting: true },
  REVEAL: NOTHING,
};

export function getPhaseConfig(phase: GamePhase): PhaseConfig {
  return PHASE_CONFIGS[phase];
}

/** Announced when a phase begins, unless the scenario has words of its own. So nothing here may hint at a certain one. */
export const PHASE_NARRATIONS: Record<GamePhase, string> = {
  LOBBY: '人到齐了就开局。',
  READING: '各读各的剧本，别让旁边的人看见。',
  INTRO: '轮流说说自己是谁，出事的时候在哪里。',
  DISCUSSION_1: '互相盘问：动机、行踪、谁能作证。',
  INVESTIGATION_1: '各处走走，把找到的东西记进案卷。',
  DISCUSSION_2: '拿手里的线索去对口供。',
  INVESTIGATION_2: '又有新的地方和东西可以查。',
  FINAL_DISCUSSION: '理顺时间线，想好要指认谁。',
  VOTING: '写下凶手的名字。揭晓之前都可以改。',
  REVEAL: '真相大白。',
};

export function narrationForPhase(phase: GamePhase, scenario: Scenario): string {
  return scenario.narrations?.[phase] ?? PHASE_NARRATIONS[phase];
}

const PHASE_ROUND: Partial<Record<GamePhase, number>> = {
  DISCUSSION_1: 1, INVESTIGATION_1: 1,
  DISCUSSION_2: 2, INVESTIGATION_2: 2,
  FINAL_DISCUSSION: 3,
};

/** The round a phase belongs to. The others leave it as it is. */
export function roundForPhase(phase: GamePhase, currentRound: number): number {
  return PHASE_ROUND[phase] ?? currentRound;
}

export function getNextPhase(current: GamePhase, sequence: GamePhase[] = FLOWS.standard): GamePhase | null {
  const index = sequence.indexOf(current);
  return index === -1 ? null : sequence[index + 1] ?? null;
}
