// A flow is the walk of a classic game through its phases. Every room keeps its own copy, see createRoom.

import type { GamePhase, Scenario } from '@/types/game';

export type FlowId = 'standard' | 'quick';

export const FLOWS: Record<FlowId, GamePhase[]> = {
  standard: [
    'LOBBY', 'READING', 'INTRO', 'DISCUSSION_1', 'INVESTIGATION_1', 'DISCUSSION_2', 'INVESTIGATION_2', 'FINAL_DISCUSSION', 'VOTING', 'REVEAL',
  ],
  // The only search is also the last one, where every clue can be found (see openRound). So the case can still be solved.
  quick: ['LOBBY', 'READING', 'INTRO', 'DISCUSSION_1', 'INVESTIGATION_1', 'FINAL_DISCUSSION', 'VOTING', 'REVEAL'],
};

export const FLOW_LABELS: Record<FlowId, { title: string }> = {
  standard: { title: '标准局' },
  quick: { title: '快速局' },
};

/** A copy, so that nobody changes the flow of all rooms through the one of a single room. */
export function resolveFlow(flowId: FlowId = 'standard'): GamePhase[] {
  return [...FLOWS[flowId]];
}

/** The other way round. Rooms from before there was a choice went the standard way. */
export function flowOf(sequence: readonly GamePhase[] = FLOWS.standard): FlowId {
  return sequence.join() === FLOWS.quick.join() ? 'quick' : 'standard';
}

// ───────────────────────── how long it takes ─────────────────────────

/** How much of its time a game spends in a phase, compared with the others. */
const WEIGHTS: Partial<Record<GamePhase, number>> = {
  READING: 3, INTRO: 2, DISCUSSION_1: 4, INVESTIGATION_1: 3, DISCUSSION_2: 4, INVESTIGATION_2: 3, FINAL_DISCUSSION: 4, VOTING: 2,
};

type Minutes = Partial<Record<GamePhase, number>>;

/** A story takes as long as it takes. With a single search it is told in half an hour or a little more. */
function wholeOf(sequence: readonly GamePhase[], estimated: number): number {
  return sequence.includes('INVESTIGATION_2') ? estimated : Math.min(estimated, Math.max(30, Math.min(40, estimated / 2)));
}

/** The minutes for every phase of a flow: what the scenario says about it, or its share of the whole. */
export function minutesOf({ estimatedDuration, phaseDurations }: Pick<Scenario, 'estimatedDuration' | 'phaseDurations'>, sequence: readonly GamePhase[]): Minutes {
  const weightOf = (phase: GamePhase): number => WEIGHTS[phase] ?? 0;
  const total = sequence.reduce((sum, phase) => sum + weightOf(phase), 0);
  const whole = wholeOf(sequence, estimatedDuration);
  const shareOf = (phase: GamePhase): number | undefined => (weightOf(phase) ? Math.max(1, Math.round(whole * weightOf(phase) / total)) : undefined);
  return Object.fromEntries(sequence.map(phase => [phase, phaseDurations ? phaseDurations[phase] : shareOf(phase)]).filter(([, minutes]) => minutes));
}

/** What the players are told beforehand. */
export function lengthsOf(scenario: Pick<Scenario, 'estimatedDuration' | 'phaseDurations'>): Record<FlowId, number> {
  const lengthOf = (flowId: FlowId): number => Object.values(minutesOf(scenario, FLOWS[flowId])).reduce((sum, minutes) => sum + minutes, 0);
  return { standard: lengthOf('standard'), quick: lengthOf('quick') };
}
