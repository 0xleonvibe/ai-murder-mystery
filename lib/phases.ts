// The phases of a classic game as the players hear of them.

import type { GamePhase } from '@/types/game';

interface PhaseWords {
  name: string;
  /** On the key of the host that leads into it. */
  enter: string;
}

/** What everybody does in one is said by `PHASE_NARRATIONS`. */
export const PHASES: Record<GamePhase, PhaseWords> = {
  LOBBY: { name: '等人', enter: '等人' },
  READING: { name: '读剧本', enter: '发剧本' },
  INTRO: { name: '自我介绍', enter: '开场' },
  DISCUSSION_1: { name: '第一轮讨论', enter: '开始讨论' },
  INVESTIGATION_1: { name: '第一轮搜证', enter: '去搜证' },
  DISCUSSION_2: { name: '第二轮讨论', enter: '回来讨论' },
  INVESTIGATION_2: { name: '第二轮搜证', enter: '再去搜证' },
  FINAL_DISCUSSION: { name: '最后讨论', enter: '最后讨论' },
  VOTING: { name: '投票指认', enter: '开始投票' },
  REVEAL: { name: '真相揭晓', enter: '揭晓真相' },
};

/** A short game has one round, and nobody counts to one. */
export function phaseName(phase: GamePhase, sequence: readonly GamePhase[]): string {
  const { name } = PHASES[phase];
  const secondRound: Partial<Record<GamePhase, GamePhase>> = { DISCUSSION_1: 'DISCUSSION_2', INVESTIGATION_1: 'INVESTIGATION_2' };
  const other = secondRound[phase];
  return other && !sequence.includes(other) ? name.replace('第一轮', '') : name;
}
