// Refuses what the game has no room for at the moment. While a request is on its way the host may move on, so this belongs
// into the step that changes the room.

import type { Room } from '@/types/game';

import { Refusal } from '../room/errors.ts';
import { getPhaseConfig } from './phase-manager.ts';

const NOT_NOW = {
  allowsChat: '现在不能说话，等到讨论的时候再说。',
  allowsInvestigation: '现在不是搜证的时候，先和大家讨论吧。',
  allowsVoting: '还没到投票的时候，等讨论完再投。',
};

export function requirePlaying(room: Room): void {
  if (room.status === 'lobby') throw new Refusal('wrong_stage', '这一局还没开始，等房主开局。');
  if (room.status === 'finished') throw new Refusal('wrong_stage', '这一局已经结束了。');
}

export function requirePhase(room: Room, what: keyof typeof NOT_NOW): void {
  requirePlaying(room);
  if (!getPhaseConfig(room.currentPhase)[what]) throw new Refusal('wrong_stage', NOT_NOW[what]);
}
