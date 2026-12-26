// Where the rooms are kept, one row each. better-sqlite3 is synchronous and there is only one process, so nothing can come
// in between while a room is being changed.

import Database from 'better-sqlite3';
import { randomInt, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { reconcile } from '../case-engine/reconcile.ts';
import { createCaseState } from '../case-engine/state.ts';
import { getCase } from '../cases/registry.ts';
import { generatePublicId } from '../room/auth.ts';
import { resolveFlow } from '../game-engine/flow.ts';
import type { FlowId } from '../game-engine/flow.ts';
import { CODE_LENGTH } from '../limits.ts';
import { DATABASE_FILE } from './files.ts';
import type { CaseState } from '@/types/case';
import type { Player, Room, Scenario } from '@/types/game';

// On globalThis, because modules are loaded again during development, and each time the file would be opened once more.
const globalForDb = globalThis as unknown as {
  __roomsDb?: Database.Database;
  __roomsLastPrune?: number;
};

// Counted from the last change. A finished room only has its ending left to look at, any other one is somebody's saved game.
const DAY_MS = 24 * 60 * 60 * 1000;
const FINISHED_ROOM_TTL_MS = Number(process.env.ROOM_TTL_MS) || 7 * DAY_MS;
const OPEN_ROOM_TTL_MS = 60 * DAY_MS;

function getDb(): Database.Database {
  if (globalForDb.__roomsDb) {
    return globalForDb.__roomsDb;
  }

  mkdirSync(dirname(DATABASE_FILE), { recursive: true });

  const instance = new Database(DATABASE_FILE);
  instance.pragma('journal_mode = WAL');
  instance.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL,
      phase TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      data TEXT NOT NULL
    );
  `);

  globalForDb.__roomsDb = instance;
  return instance;
}

/** Deletes rooms past their TTL and returns how many. Pass `now` for deterministic tests. */
export function pruneRooms(now = Date.now()): number {
  return getDb()
    .prepare(`DELETE FROM rooms WHERE updated_at < CASE status WHEN 'finished' THEN ? ELSE ? END`)
    .run(now - FINISHED_ROOM_TTL_MS, now - OPEN_ROOM_TTL_MS).changes;
}

const PRUNE_INTERVAL_MS = 60 * 60 * 1000;

/** Done along the way when a room is opened: the server has nothing else that comes by regularly. */
function maybePruneRooms(now: number): void {
  const lastPrune = globalForDb.__roomsLastPrune ?? 0;
  if (now - lastPrune > PRUNE_INTERVAL_MS) {
    globalForDb.__roomsLastPrune = now;
    pruneRooms(now);
  }
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no easily-confused chars

function generateRoomCode(): string {
  const database = getDb();
  const existsStmt = database.prepare('SELECT 1 FROM rooms WHERE code = ?');

  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i += 1) {
      code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
    }

    if (!existsStmt.get(code)) {
      return code;
    }
  }

  throw new Error('Failed to generate a unique room code');
}

function persist(room: Room): void {
  const database = getDb();
  database
    .prepare(
      `INSERT INTO rooms (id, code, status, phase, updated_at, data)
       VALUES (@id, @code, @status, @phase, @updated_at, @data)
       ON CONFLICT(id) DO UPDATE SET
         code = excluded.code,
         status = excluded.status,
         phase = excluded.phase,
         updated_at = excluded.updated_at,
         data = excluded.data`,
    )
    .run({
      id: room.id,
      code: room.code,
      status: room.status,
      phase: room.currentPhase,
      updated_at: room.updatedAt,
      data: JSON.stringify(room),
    });
}

function parseRow(row: { data: string } | undefined): Room | undefined {
  if (!row) {
    return undefined;
  }

  const room = JSON.parse(row.data) as Room;
  if (!room.caseState) return room;
  // A game that an earlier release saved lacks what has been added to the progress since, and its case may have changed.
  const caseState = { ...createCaseState(), ...room.caseState };
  const file = getCase(room.scenarioId)?.file;
  return { ...room, caseState: file ? reconcile(file, caseState) : caseState };
}

interface CreateRoomInput {
  scenarioId: string;
  hostName: string;
  flowId?: FlowId;
  /** Classic mode: phases end by themselves when their time is up. The game is still started by the host. */
  autoAdvance?: boolean;
  /** Classic mode: a scenario of the host's own, with everything it hides. `scenarioId` is then the id it gives itself. */
  customScenario?: Scenario;
  /** Makes it a detective room; `scenarioId` is then the id of the case. */
  caseState?: CaseState;
}

export function newPlayer(name: string, isHost: boolean): Player {
  return { id: randomUUID(), publicId: generatePublicId(), name, isHost, connected: true, joinedAt: Date.now() };
}

export function createRoom(input: CreateRoomInput): Room {
  const now = Date.now();
  const hostPlayer = newPlayer(input.hostName.trim() || '房主', true);

  const room: Room = {
    id: randomUUID(),
    code: generateRoomCode(),
    scenarioId: input.scenarioId,
    status: 'lobby',
    currentPhase: 'LOBBY',
    round: 1,
    phaseSequence: resolveFlow(input.flowId),
    autoAdvance: input.autoAdvance === true,
    customScenario: input.customScenario,
    hostPlayerId: hostPlayer.id,
    ownerPlayerId: hostPlayer.id,
    players: [hostPlayer],
    characterControl: {},
    characterMemories: {},
    discoveredClues: {},
    publicClues: [],
    groupChatHistory: [],
    privateChats: {},
    votes: {},
    ...(input.caseState ? { mode: 'detective', caseState: input.caseState } : {}),
    createdAt: now,
    updatedAt: now,
  };

  maybePruneRooms(now);
  persist(room);
  return room;
}

export function getRoom(id: string): Room | undefined {
  const database = getDb();
  return parseRow(database.prepare('SELECT data FROM rooms WHERE id = ?').get(id) as { data: string } | undefined);
}

export function getRoomByCode(code: string): Room | undefined {
  const database = getDb();
  return parseRow(
    database.prepare('SELECT data FROM rooms WHERE code = ?').get(code.toUpperCase()) as
      | { data: string }
      | undefined,
  );
}

/**
 * Atomic read-modify-write. `change` receives the stored room and returns the next one (null = store nothing), plus
 * whatever its caller wants to know about it. Runs inside a transaction so concurrent requests cannot lose each other's
 * writes. The old room is handed back as `before`, so `change` must not modify what it was given.
 */
export function changeRoom<T>(
  id: string,
  change: (room: Room) => { next: Room | null; result?: T },
): { before: Room; room: Room; result?: T } | undefined {
  return getDb().transaction(() => {
    const before = getRoom(id);
    if (!before) {
      return undefined;
    }

    const { next, result } = change(before);
    if (!next) {
      return { before, room: before, result };
    }

    const room: Room = { ...next, rev: (before.rev ?? 0) + 1, updatedAt: Date.now() };
    persist(room);
    return { before, room, result };
  })();
}

/** changeRoom for callers that only need the room back. A mutator that returns null leaves the room as it is. */
export function updateRoom(id: string, mutator: (room: Room) => Room | null): Room | undefined {
  return changeRoom(id, room => ({ next: mutator(room) }))?.room;
}
