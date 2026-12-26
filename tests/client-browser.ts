// As much of a browser as lib/client needs, for the client-*.test.ts files. Nothing moves by itself: time passes, the
// network answers and the event stream speaks when the test says so. Import it before anything from lib/client.

import { mock } from 'node:test';

const define = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

// ───────────────────────── page ─────────────────────────

const stored = new Map<string, string>();
export const storage = {
  /** Safari without cookies, or a full disk. */
  broken: false,
  getItem: (key: string) => access(() => stored.get(key) ?? null),
  setItem: (key: string, value: string) => access(() => { stored.set(key, value); }),
};
function access<T>(run: () => T): T {
  if (storage.broken) throw new Error('denied');
  return run();
}

export const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
export const browserWindow = Object.assign(new EventTarget(), {
  localStorage: storage,
  matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
});
define('document', page);
define('window', browserWindow);
define('localStorage', storage);

/** What a page sends off when it is put away. */
export const beacons: { path: string; body: unknown }[] = [];
define('navigator', { sendBeacon: (path: string, body: string) => beacons.push({ path, body: JSON.parse(body) }) });

export function show(visible: boolean): void {
  page.visibilityState = visible ? 'visible' : 'hidden';
  page.dispatchEvent(new Event('visibilitychange'));
}

// ───────────────────────── clock ─────────────────────────

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });

/** Lets everything that is ready to run, run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => { setImmediate(resolve); });
}

/** In small steps, because what one timer starts may set the next one. */
export async function pass(ms: number): Promise<void> {
  await settle();
  for (let left = ms; left > 0; left -= 20) {
    mock.timers.tick(Math.min(20, left));
    await settle();
  }
}

// ───────────────────────── network ─────────────────────────

export interface SentRequest {
  path: string;
  body: unknown;
  /** Given up by the page. */
  aborted: () => boolean;
  answer: (data: unknown, status?: number, headers?: Record<string, string>) => Promise<void>;
  /** The connection breaks before anything has arrived. */
  lose: () => Promise<void>;
  /** Starts an event stream as the answer. */
  stream: () => { write: (text: string | Uint8Array) => Promise<void>; end: () => Promise<void>; lose: () => Promise<void> };
}

export const requests: SentRequest[] = [];
const offline = () => new TypeError('Failed to fetch');

define('fetch', (path: string, { body, signal }: RequestInit) => new Promise<Response>((resolve, reject) => {
  signal?.addEventListener('abort', () => reject(offline()));
  requests.push({
    path,
    body: body ? JSON.parse(String(body)) : undefined,
    aborted: () => Boolean(signal?.aborted),
    answer: (data, status = 200, headers = {}) => {
      resolve(new Response(typeof data === 'string' ? data : JSON.stringify(data), { status, headers }));
      return settle();
    },
    lose: () => {
      reject(offline());
      return settle();
    },
    stream: () => {
      let controller!: ReadableStreamDefaultController<Uint8Array>;
      resolve(new Response(new ReadableStream<Uint8Array>({ start: given => { controller = given; } })));
      signal?.addEventListener('abort', () => { try { controller.error(offline()); } catch { /* already closed */ } });
      return {
        write: text => { controller.enqueue(typeof text === 'string' ? new TextEncoder().encode(text) : text); return settle(); },
        end: () => { controller.close(); return settle(); },
        lose: () => { controller.error(offline()); return settle(); },
      };
    },
  });
}));

/** The newest request to an address ending like this. */
export function latest(end: string): SentRequest {
  const request = requests.findLast(({ path }) => path.endsWith(end));
  if (!request) throw new Error(`nothing was sent to ${end}`);
  return request;
}
export const sentTo = (end: string): SentRequest[] => requests.filter(({ path }) => path.endsWith(end));

// ───────────────────────── event stream ─────────────────────────

export class FakeEventSource {
  static all: FakeEventSource[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onerror?: () => void;
  closed = false;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    FakeEventSource.all.push(this);
  }
  static get current(): FakeEventSource { return FakeEventSource.all[FakeEventSource.all.length - 1]; }
  say(event: object): void { this.onmessage?.({ data: JSON.stringify(event) }); }
  close(): void { this.closed = true; }
}
define('EventSource', FakeEventSource);
