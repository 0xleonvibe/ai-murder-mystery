// Keeps the picture of one room up to date, in both modes. The event stream says that something has changed; the change
// itself is fetched, one request at a time. Streams break in ways the browser does not notice (locked screens, a change
// of Wi-Fi), so silence and waking up count as a break too, and every break is healed by starting both again.
//
// The stream also tells the others that somebody is here. So there is none while the page is out of sight.

import type { RoomEvent } from '@/lib/realtime/room-bus';
import type { CasePingEvent } from '@/types/case';

import { fetchView, sayGone, sayHere, type ApiError } from './api.ts';
import { randomId } from './random-id.ts';
import { reconnected } from './reconnect.ts';

export type Connection =
  /** Nothing has arrived yet. */
  | 'loading'
  | 'ready'
  /** The server cannot be reached. Tried again until it can. */
  | 'reconnecting'
  /** The room does not exist (any more). */
  | 'gone'
  /** Classic mode only: the case was changed in the middle of the game. */
  | 'outdated'
  /** This browser has no seat in the room: never joined, or removed by the host. */
  | 'signed_out';

/** What a refusal of the state means for the room. After any other failure it is asked for again. */
const ENDS: Partial<Record<ApiError['code'], Connection>> = { unauthenticated: 'signed_out', not_found: 'gone', outdated: 'outdated' };

interface Listener<View> {
  /** The newest `rev` the page has, from whatever source. */
  rev: () => number;
  onView: (view: View) => void;
  /** Hears the events without a `rev`. true: the state has to be fetched to know what has changed. */
  onEvent?: (event: RoomEvent) => boolean;
  /** A new stream: whatever the events said since the last one is lost. */
  onGap?: () => void;
  onConnection: (connection: Connection) => void;
}

export interface RoomSync {
  /** true: a state has arrived that was read after this call. false: it could not be had. */
  refresh: () => Promise<boolean>;
  close: () => void;
}

type Timer = 'silence' | 'settle' | 'retry' | 'wake';

const isInSight = (): boolean => document.visibilityState === 'visible';

/** The server pings every 20 s. */
const SILENCE_MS = 45_000;
/** Requests made in the instant an iPad wakes up tend to hang. */
const WAKE_MS = 300;
/** The answer to the player's own action usually brings the announced change by itself. */
const SETTLE_MS = 120;
const RETRY_MS = [1000, 2000, 4000, 8000];

export function syncRoom<View>(roomId: string, { rev, onView, onEvent, onGap, onConnection }: Listener<View>): RoomSync {
  const timers = new Map<Timer, ReturnType<typeof setTimeout>>();
  let stream: { name: string; source: EventSource } | null = null;
  let fetching: AbortController | null = null;
  let closed = false;
  /** Whoever wants to know of the next state that is asked for. */
  const waiting: ((hasArrived: boolean) => void)[] = [];
  /** Highest `rev` announced since the last request went out. */
  let announced = 0;
  let failures = 0;
  /** Something did not get through since the last state. */
  let isCutOff = false;

  function after(name: Timer, ms: number, run: () => void): void {
    cancel(name);
    timers.set(name, setTimeout(() => { timers.delete(name); run(); }, ms));
  }

  function cancel(name: Timer): void {
    clearTimeout(timers.get(name));
    timers.delete(name);
  }

  function stop(): void {
    for (const name of timers.keys()) cancel(name);
    stream?.source.close();
    stream = null;
    fetching?.abort();
    fetching = null;
  }

  /** Drops the stream and any request that may be hanging, and starts afresh. */
  function restart(): void {
    stop();
    listen();
    void load();
  }

  function retryLater(): void {
    isCutOff = true;
    if (timers.has('retry') || !isInSight()) return;
    after('retry', RETRY_MS[Math.min(failures, RETRY_MS.length - 1)], restart);
    failures += 1;
  }

  function listen(): void {
    onGap?.();
    if (!isInSight()) return;
    const name = randomId();
    const opened = new EventSource(`/api/room/${roomId}/events?stream=${name}`);
    stream = { name, source: opened };
    // Whatever changed while nobody was listening was not announced.
    opened.onopen = () => { heard(); announce(Infinity); };
    opened.onmessage = event => {
      heard();
      failures = 0;
      const said = JSON.parse(event.data) as RoomEvent | CasePingEvent;
      if (said.type === 'ping') sayHere(roomId, name);
      if ('rev' in said) announce(said.rev);
      else if (onEvent?.(said)) announce(Infinity);
    };
    opened.onerror = () => { opened.close(); retryLater(); };
    heard();
  }

  function heard(): void {
    after('silence', SILENCE_MS, restart);
  }

  function announce(newest: number): void {
    if (newest <= rev()) return;
    announced = Math.max(announced, newest);
    after('settle', SETTLE_MS, () => { if (announced > rev() && !fetching) void load(); });
  }

  function refresh(): Promise<boolean> {
    return new Promise(resolve => {
      if (closed) return resolve(false);
      waiting.push(resolve);
      if (!fetching) void load();
    });
  }

  async function load(): Promise<void> {
    const request = new AbortController();
    fetching = request;
    announced = 0;
    // Those who come in the meantime may be waiting for something newer.
    const served = waiting.length;
    const reply = await fetchView<View>(roomId, request.signal);
    if (fetching !== request) return;
    fetching = null;
    if (reply.ok) {
      onView(reply.data);
      onConnection('ready');
      if (isCutOff) reconnected();
      isCutOff = false;
    } else {
      const end = ENDS[reply.error.code];
      if (end) close();
      else retryLater();
      onConnection(end ?? 'reconnecting');
    }
    answer(served, reply.ok);
    if (waiting.length || (reply.ok && announced > rev())) void load();
  }

  function answer(count: number, hasArrived: boolean): void {
    for (const resolve of waiting.splice(0, count)) resolve(hasArrived);
  }

  function comeBack(): void {
    after('wake', WAKE_MS, restart);
  }

  /** The page is put away, or closed. A request that is under way may still arrive. */
  function goAway(): void {
    // Timers that ran out while the device slept would all fire in the instant it wakes up.
    for (const name of timers.keys()) cancel(name);
    if (!stream) return;
    sayGone(roomId, stream.name);
    stream.source.close();
    stream = null;
  }

  function onVisibility(): void {
    if (isInSight()) comeBack();
    else goAway();
  }

  function onPageShow({ persisted }: PageTransitionEvent): void {
    if (persisted) comeBack();
  }

  function close(): void {
    closed = true;
    stop();
    answer(waiting.length, false);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', goAway);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('online', restart);
  }

  // An iPad does not always fire both of the first two when a page is put away or closed.
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', goAway);
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('online', restart);
  restart();
  return { refresh, close };
}
