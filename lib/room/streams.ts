// The event stream that a page keeps open while somebody has it in front of them, and what it says about who is there. A
// tablet that falls asleep or runs out of power leaves its connection behind, and whatever is written into it is lost
// without an error. So a page has to answer now and then, and says so itself when it is put away.

import { subscribe } from '../realtime/room-bus.ts';
import { encodeSSE } from '../realtime/sse.ts';
import { getRoom } from '../store/rooms.ts';
import { connect, disconnect } from './presence.ts';

const PING_MS = Number(process.env.MM_PING_MS) || 20_000;
/** One answer can get lost on the way. Without two in a row nobody is there. */
const PINGS_UNANSWERED = 2;

interface Stream {
  /** Pings since the page was last heard of. */
  unanswered: number;
  end: () => void;
}

// On globalThis, because modules are loaded again during development while the streams stay open.
const globalForStreams = globalThis as unknown as { __roomStreams?: Map<string, Stream> };
const streams = (globalForStreams.__roomStreams ??= new Map());

const keyOf = (roomId: string, playerId: string, name: string): string => `${roomId}/${playerId}/${name}`;

/**
 * Everything that happens in the room, for one page. `name` is what the page calls this stream in `hear`. Until it ends the
 * player counts as present; a page that goes away is noticed by the abort of its request, by `cancel`, or by both.
 */
export function openStream(roomId: string, playerId: string, name: string, request: AbortSignal): ReadableStream<Uint8Array> {
  const key = keyOf(roomId, playerId, name);
  const stream: Stream = { unanswered: 0, end: () => {} };
  return new ReadableStream<Uint8Array>({
    start(controller) {
      let isOpen = true;
      const send = (event: object): void => { if (isOpen) controller.enqueue(encodeSSE(event)); };
      const unsubscribe = subscribe(roomId, send, { playerId, end: () => stream.end() });
      // The pings also tell a page that has missed something how far the room has come.
      const pings = setInterval(() => {
        const room = getRoom(roomId);
        if (!room?.players.some(player => player.id === playerId) || stream.unanswered === PINGS_UNANSWERED) return stream.end();
        stream.unanswered += 1;
        send({ type: 'ping', rev: room.rev ?? 0 });
      }, PING_MS);
      stream.end = () => {
        if (!isOpen) return;
        isOpen = false;
        clearInterval(pings);
        unsubscribe();
        if (streams.get(key) === stream) streams.delete(key);
        disconnect(roomId, playerId);
        try {
          controller.close();
        } catch {
          // The reader has closed it already.
        }
      };
      streams.set(key, stream);
      // Whatever has happened before, the page has to fetch.
      send({ type: 'room_state' });
      connect(roomId, playerId);
      request.addEventListener('abort', stream.end);
    },
    cancel: () => stream.end(),
  });
}

/** What a page says of itself: that a ping has reached somebody, or (`here: false`) that it has been put away. */
export function hear(roomId: string, playerId: string, { stream: name, here }: { stream: string; here: boolean }): void {
  const stream = streams.get(keyOf(roomId, playerId, name));
  if (!stream) return;
  if (here) stream.unanswered = 0;
  else stream.end();
}
