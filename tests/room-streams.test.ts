// lib/room/streams.ts: a player is there for as long as a page of theirs answers.
// Run: node --experimental-strip-types tests/room-streams.test.ts

import { GRACE_MS, PING_MS, wait } from './room-setup.ts';

import type { Room } from '@/types/game';

import * as rooms from '../lib/cases/room-case.ts';
import { isOnline } from '../lib/realtime/room-bus.ts';
import { sitDown } from '../lib/room/seats.ts';
import { hear, openStream } from '../lib/room/streams.ts';
import { getRoom } from '../lib/store/rooms.ts';
import { check, finish } from './support/check.ts';

/** Three pings: two that get no answer, and the one that is not sent any more. And a margin for a busy machine. */
const SILENT_MS = 3 * PING_MS + 60;

let pages = 0;
/** A page with the room open. `answers`: somebody has it in front of them. */
class Page {
  answers: boolean;
  ended = false;
  readonly name = `page-${(pages += 1)}`;
  private readonly room: Room;
  private readonly playerId: string;
  private readonly request = new AbortController();
  constructor(room: Room, playerId: string, answers = true) {
    this.room = room;
    this.playerId = playerId;
    this.answers = answers;
    void this.read(openStream(room.id, playerId, this.name, this.request.signal));
  }
  private async read(stream: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stream.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      if (this.answers && new TextDecoder().decode(part.value).includes('"ping"')) this.say(true);
    }
    this.ended = true;
  }
  say(here: boolean): void {
    hear(this.room.id, this.playerId, { stream: this.name, here });
  }
  /** The browser closes the connection. */
  close(): void {
    this.request.abort();
  }
}

const hostOf = (room: Room): string => getRoom(room.id)!.hostPlayerId;
function table(): { room: Room; owner: string; guest: string } {
  const room = rooms.openCaseRoom('mini-case', '甲');
  return { room, owner: room.hostPlayerId, guest: sitDown(room.id, '乙').player.id };
}

console.log('a device that has fallen asleep');
{
  const { room, owner, guest } = table();
  const [asleep, awake] = [new Page(room, owner, false), new Page(room, guest)];
  await wait(PING_MS / 2);
  check('is there at first', isOnline(room.id, owner) && isOnline(room.id, guest));
  await wait(SILENT_MS);
  check('is not there any more once two pings got no answer, though its stream was open', !isOnline(room.id, owner) && asleep.ended);
  check('whoever answers stays', isOnline(room.id, guest) && !awake.ended && hostOf(room) === owner);
  await wait(GRACE_MS + 200);
  check('and leads on after the grace', hostOf(room) === guest);
  const back = new Page(room, owner);
  await wait(10);
  check('until the owner is back', hostOf(room) === owner && isOnline(room.id, owner));
  for (const page of [awake, back]) page.close();
  await wait(10);
  check('closing the page is noticed at once', !isOnline(room.id, owner) && !isOnline(room.id, guest));
}

console.log('a page that is put away');
{
  const { room, owner, guest } = table();
  const [first, second] = [new Page(room, owner), new Page(room, owner)];
  const others = new Page(room, guest);
  first.say(false);
  check('is not missed while the same seat has another one in front of them', isOnline(room.id, owner) && !second.ended);
  second.say(false);
  check('after the last one nobody is there', !isOnline(room.id, owner) && hostOf(room) === owner);
  const again = new Page(room, owner);
  second.say(false);
  await wait(GRACE_MS + 200);
  check('a late word about it does not touch the next one', isOnline(room.id, owner) && !again.ended && hostOf(room) === owner);
  for (const page of [again, others]) page.close();
}

finish();
