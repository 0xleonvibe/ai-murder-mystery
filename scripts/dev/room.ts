// A player without a browser: takes a seat in a room of a running slot (scripts/dev/serve.mjs) and plays through the
// same requests as the app.

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import type { CaseAction, CaseCard, CaseFile, CaseRequest, CaseView } from '../../types/case.ts';
import type { GamePhase, PlayerRoomView, Scenario } from '../../types/game.ts';

import { miniCase } from '../../tests/fixtures/mini-case.ts';
import { asOffered, isChoice } from '../../tests/support/options.ts';
import { addressOf } from './slots.mjs';

/** A case as it was written. Print nothing of it but ids: whoever runs a script may not know the story. */
export const caseFile = (id: string): CaseFile =>
  id === miniCase.id ? miniCase : JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../data/cases', `${id}.json`), 'utf8'));

/** Whether the slot was started with MM_WORDLESS=1. */
export async function isWordless(slot: string, file: CaseFile): Promise<boolean> {
  const cards = await (await fetch(`${addressOf(slot)}/api/cases`)).json() as CaseCard[];
  const card = cards.find(entry => entry.id === file.id);
  if (!card) throw new Error(`${slot} does not have ${file.id}`);
  return card.title !== file.title;
}

export class RemoteRoom {
  private readonly slot: string;
  private readonly base: string;
  private readonly cookies = new Map<string, string>();
  private seat = { roomId: '', code: '' };
  private file = miniCase;

  private constructor(slot: string) {
    this.slot = slot;
    this.base = addressOf(slot);
  }

  static async open(slot: string, caseId: string): Promise<RemoteRoom> {
    const room = new RemoteRoom(slot);
    room.file = caseFile(caseId);
    room.seat = await room.send('/api/room', { mode: 'detective', caseId, hostName: '沈砚' });
    return room;
  }

  /** Classic mode with an imported scenario: one human, the others are played by the server. */
  static async openClassic(slot: string, customScenario: Scenario): Promise<RemoteRoom> {
    const room = new RemoteRoom(slot);
    room.seat = await room.send('/api/room', { mode: 'classic', hostName: '沈砚', customScenario });
    return room;
  }

  /** Somebody else takes a seat in this room. */
  async invite(name: string): Promise<RemoteRoom> {
    const guest = new RemoteRoom(this.slot);
    Object.assign(guest, { file: this.file, seat: { ...this.seat } });
    await guest.post('join', { name });
    return guest;
  }

  get url(): string {
    return `${this.base}/room/${this.seat.code}`;
  }

  /** Detective mode: plays actions by the ids of the case file. */
  async play(...actions: CaseAction[]): Promise<void> {
    for (const authored of actions) {
      const action = isChoice(authored) ? asOffered(authored, this.file, await this.view()) : authored;
      await this.patiently('case', { requestId: randomUUID(), action } satisfies CaseRequest);
    }
  }

  /** Detective mode: what this player sees. */
  view(): Promise<CaseView> {
    return this.send(`/api/room/${this.seat.roomId}/state`);
  }

  /** Classic mode: what this player sees. */
  classicView(): Promise<PlayerRoomView> {
    return this.send(`/api/room/${this.seat.roomId}/state`);
  }

  /**
   * Classic mode: goes on to `phase`, hears everybody introduce themselves, asks something in every discussion, searches
   * in every round and votes. Nobody speaks to an empty room, so it listens meanwhile. A slot started with
   * MM_TABLE_PACE=0 takes no time over it.
   */
  async playClassic(phase: GamePhase): Promise<void> {
    if (phase === 'LOBBY') return;
    const leave = this.listen();
    let { room, scenario, yourCharacter } = await this.post<PlayerRoomView>('start', {});
    while (room.currentPhase !== phase) {
      const now = room.currentPhase;
      if (now === 'INTRO') await this.hear(scenario.characters.length - 1);
      if (now.startsWith('DISCUSSION')) {
        const { length } = room.groupChatHistory;
        await this.post('group-chat', { id: randomUUID(), message: '昨晚十点以后，各位都在哪里？' });
        await this.hear(1, length);
      }
      if (now.startsWith('INVESTIGATION')) {
        for (const place of scenario.locations.slice(0, room.investigationBudget)) await this.post('investigate', { locationId: place.id });
      }
      if (now === 'VOTING') {
        const suspect = scenario.characters.find(({ id }) => id !== yourCharacter?.id && (room.runoff?.includes(id) ?? true));
        await this.post('vote', { accusedCharacterId: suspect?.id });
      }
      ({ room, scenario, yourCharacter } = await this.post<PlayerRoomView>('advance', { expectedPhase: now, force: true }));
    }
    leave();
  }

  /** Keeps the room open like a page does, and says now and then that somebody is there. Returns how to close it. */
  listen(): () => void {
    const page = new AbortController();
    const stream = randomUUID();
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    fetch(`${this.base}/api/room/${this.seat.roomId}/events?stream=${stream}`, { headers: { cookie }, signal: page.signal })
      .then(({ body }) => body?.pipeTo(new WritableStream()))
      .catch(() => {});
    const answers = setInterval(() => { this.post('events', { stream, here: true }).catch(() => {}); }, 15_000);
    return () => { clearInterval(answers); page.abort(); };
  }

  /** Waits for so many lines of those whom nobody plays, not counting the first messages. Somebody may have none left. */
  private async hear(lines: number, from = 0): Promise<void> {
    for (const end = Date.now() + 40_000; Date.now() < end;) {
      const { room } = await this.classicView();
      if (room.groupChatHistory.slice(from).filter(({ role }) => role === 'npc').length >= lines) return;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }

  /** What Playwright calls a `storageState`: a browser that opens with it sits on the same seat. */
  session() {
    return {
      cookies: [...this.cookies].map(([name, value]) => ({ name, value, domain: 'localhost', path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Lax' as const })),
      origins: [],
    };
  }

  /** A real case takes more actions than one player may send in a minute, so this one waits like a player would. */
  private async patiently(route: string, body: unknown): Promise<void> {
    for (;;) {
      try {
        await this.post(route, body);
        return;
      } catch (error) {
        if (!String(error).includes('rate_limited')) throw error;
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
  }

  private post<T>(route: string, body: unknown): Promise<T> {
    return this.send(`/api/room/${this.seat.roomId}/${route}`, body);
  }

  /** GET without a body, POST with one. */
  private async send<T>(address: string, body?: unknown): Promise<T> {
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const response = await fetch(this.base + address, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(';')[0];
      this.cookies.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1));
    }
    if (!response.ok) throw new Error(`${address}: ${response.status} ${((await response.json().catch(() => ({}))) as { code?: string }).code ?? ''}`);
    return response.json() as Promise<T>;
  }
}
