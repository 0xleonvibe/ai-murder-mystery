// What the players of a classic room hear at once. Everything else they fetch with the state.

import type { Room } from '@/types/game';

import { publish } from '../realtime/room-bus.ts';
import { toPublicMessage } from '../scenarios/projection.ts';

interface Change {
  before: Room;
  room: Room;
}

/** What has been said at the table since. Not the notes: they are not the same for everybody. */
export function tellLines({ before, room }: Change): void {
  for (const message of room.groupChatHistory.slice(before.groupChatHistory.length)) {
    if (message.kind !== 'note') publish(room.id, { type: 'group_message', message: toPublicMessage(message, room) });
  }
}

/** How many have voted, and not for whom. */
export function tellVotes({ id, votes }: Room): void {
  publish(id, { type: 'vote_update', voteCount: Object.keys(votes).length });
}
