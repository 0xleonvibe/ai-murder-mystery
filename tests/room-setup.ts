// Import this first in every room test: it gives the process a database of its own, which is removed at the end, no
// language model, a host who is replaced after a moment instead of a minute and a half, and NPCs who do not pause.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { CaseAction } from '@/types/case';
import type { Room } from '@/types/game';

import { Refusal } from '../lib/room/errors.ts';
import { miniCase } from './fixtures/mini-case.ts';
import { asOffered, isChoice } from './support/options.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-room-'));
export const GRACE_MS = 200;
export const PING_MS = 40;
Object.assign(process.env, {
  DATABASE_PATH: path.join(dir, 'game.db'), ROOM_AUTH_SECRET: 'test-secret', MM_HOST_GRACE_MS: String(GRACE_MS), MM_PING_MS: String(PING_MS), MM_TABLE_PACE: '0',
});
for (const name of ['GOOGLE_GENERATIVE_AI_API_KEY', 'ANTHROPIC_API_KEY', 'MM_FAKE_LLM', 'ROOM_TTL_MS']) delete process.env[name];

process.on('exit', () => {
  // Windows does not delete a file that is still open.
  (globalThis as { __roomsDb?: { close: () => void } }).__roomsDb?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

export const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

let requests = 0;
export const newRequestId = (): string => `request-${String((requests += 1)).padStart(12, '0')}`;

/** What becomes of a step: 'ok', or the code of the refusal. */
export function codeOf(step: () => unknown): string {
  try {
    step();
    return 'ok';
  } catch (cause) {
    if (cause instanceof Refusal) return cause.problem.code;
    throw cause;
  }
}

type Modules = typeof import('../lib/cases/room-case.ts');

/** Plays actions in a room of the development case, one after another, and stops at the first refusal. */
export function playAll({ playAction, viewCaseRoom }: Pick<Modules, 'playAction' | 'viewCaseRoom'>, room: Room, playerId: string, actions: CaseAction[]): void {
  for (const authored of actions) {
    const action = isChoice(authored) ? asOffered(authored, miniCase, viewCaseRoom(room.id, playerId)!) : authored;
    const code = codeOf(() => playAction(room.id, playerId, { requestId: newRequestId(), action }));
    if (code !== 'ok') throw new Error(`${JSON.stringify(action)} was refused: ${code}`);
  }
}
