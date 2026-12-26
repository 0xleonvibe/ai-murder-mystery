// What can be done in a phase of a classic game.

import type { GamePhase } from '@/types/game';

import { getPhaseConfig } from '../../game-engine/phase-manager.ts';

export const canTalk = (phase: GamePhase): boolean => getPhaseConfig(phase).allowsChat;
export const canSearch = (phase: GamePhase): boolean => getPhaseConfig(phase).allowsInvestigation;
export const canVote = (phase: GamePhase): boolean => getPhaseConfig(phase).allowsVoting;

/** Why nothing can be said in a phase without talk. */
export function silenceOf(phase: GamePhase): string {
  if (phase === 'READING') return '剧本读完再开口。';
  return phase === 'REVEAL' ? '这一局已经结束了。' : '搜证的时候不谈话，回来再说。';
}
