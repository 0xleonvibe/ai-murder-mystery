// A classic room as the server keeps it, and what each of its players sees of it. The rules play, nothing is made up.

import type { GamePhase, PlayerRoomView, PublicMessage, Room, RoomStatus } from '@/types/game';

import { toScenario } from '../../lib/case-engine/classic-adapter.ts';
import { FLOWS } from '../../lib/game-engine/flow.ts';
import { initializeMemory } from '../../lib/game-engine/memory-manager.ts';
import { projectRoomForPlayer } from '../../lib/scenarios/projection.ts';
import { miniAssets, miniCase } from '../fixtures/mini-case.ts';

export const scenario = toScenario(miniCase, miniAssets);

const statusIn = (phase: GamePhase): RoomStatus => (phase === 'LOBBY' ? 'lobby' : phase === 'REVEAL' ? 'finished' : 'in_progress');

/** 沈砚 plays ch_a and is the host, 顾平 plays ch_b, and nobody plays ch_c. */
export class Table {
  room: Room;

  constructor(phase: GamePhase, id = 'r1') {
    const [first, second, third] = scenario.characters;
    const player = (i: number, name: string, characterId: string) => ({
      id: `p${i}`, publicId: `public${i}`, name, isHost: i === 0, assignedCharacterId: phase === 'LOBBY' ? undefined : characterId, connected: true, joinedAt: 0,
    });
    this.room = {
      id, code: 'ABCDE', scenarioId: scenario.id, status: statusIn(phase), currentPhase: phase, round: 1, phaseSequence: FLOWS.standard, hostPlayerId: 'p0',
      players: [player(0, '沈砚', first.id), player(1, '顾平', second.id)],
      characterControl: { [first.id]: { kind: 'human', playerId: 'p0' }, [second.id]: { kind: 'human', playerId: 'p1' }, [third.id]: { kind: 'npc' } },
      characterMemories: { [third.id]: initializeMemory(third) },
      discoveredClues: {}, publicClues: [], groupChatHistory: [], privateChats: {}, votes: {}, rev: 1, createdAt: 0, updatedAt: 0,
    };
  }

  /** One change, as the server would store it. */
  change(step: (room: Room) => Room): this {
    this.room = { ...step(this.room), rev: this.room.rev! + 1 };
    return this;
  }

  view(playerId = 'p0'): PlayerRoomView {
    return projectRoomForPlayer(this.room, scenario, playerId)!;
  }

  /** What was said last, as everybody hears it. */
  get lastLine(): PublicMessage {
    return this.view().room.groupChatHistory.at(-1)!;
  }
}
