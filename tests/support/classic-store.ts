// Classic rooms in the store, with players who are online. Import ../room-setup.ts first.

import type { GamePhase, Room, Scenario } from '@/types/game';

import { initializeMemory } from '../../lib/game-engine/memory-manager.ts';
import { markConnected, subscribe } from '../../lib/realtime/room-bus.ts';
import type { RoomEvent } from '../../lib/realtime/room-bus.ts';
import { createRoom, getRoom, newPlayer, updateRoom } from '../../lib/store/rooms.ts';
import { scenario } from './classic.ts';

/** The first characters are played by as many `humans`, who are all there. Nobody plays the others. */
export function openTable(phase: GamePhase, humans = 1, played: Scenario = scenario): Room {
  const { id } = createRoom({ scenarioId: played.id, hostName: '沈砚', customScenario: played });
  return updateRoom(id, room => {
    const guests = Array.from({ length: humans - 1 }, (_, i) => newPlayer(`玩家${i + 2}`, false));
    const players = [...room.players, ...guests].map((player, i) => ({ ...player, assignedCharacterId: played.characters[i].id }));
    for (const player of players) markConnected(id, player.id);
    return {
      ...room, players, status: 'in_progress', currentPhase: phase,
      characterControl: Object.fromEntries(played.characters.map((character, i) => [character.id, players[i] ? { kind: 'human', playerId: players[i].id } : { kind: 'npc' }])),
      characterMemories: Object.fromEntries(played.characters.slice(humans).map(character => [character.id, initializeMemory(character)])),
    };
  })!;
}

/** What has been said at the table so far, by whom: `ch_b 我从没进过仓库。` */
export const linesAt = ({ id }: Room): string[] => getRoom(id)!.groupChatHistory.map(({ characterId = 'system', content }) => `${characterId} ${content}`);

/** Everything that the players hear from now on. */
export function listenTo({ id }: Room): RoomEvent[] {
  const heard: RoomEvent[] = [];
  subscribe(id, event => heard.push(event));
  return heard;
}

/** Waits until something has come about. Whatever is checked afterwards tells whether it has. */
export async function until(isDone: () => boolean, ms = 2_000): Promise<void> {
  for (const end = Date.now() + ms; !isDone() && Date.now() < end;) await new Promise(resolve => setTimeout(resolve, 5));
}
