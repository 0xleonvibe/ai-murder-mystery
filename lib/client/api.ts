// Every request to the server. Nothing here throws: a call answers with its data, or with an error whose `message` can
// be shown to the player as it is.

import type { FlowId } from '@/lib/game-engine/flow';
import type { ActionError, ActionResponse, AskEvent, AskRequest, CaseCard, CaseRequest, CaseStage } from '@/types/case';
import type { ClassicCode, ClassicInvitation, RoomMode, RoomStatus } from '@/types/game';

import { keepRecord } from './records.ts';

export interface ApiError {
  /**
   * 'network': no usable answer arrived (offline, timeout, broken connection), so the request may or may not have gone
   * through. Every other code: the server answered and said no.
   */
  code: 'network' | ActionError['code'] | ClassicCode;
  message: string;
}

export type Reply<T> = { ok: true; data: T } | { ok: false; error: ApiError };

const TIMEOUT_MS = 15_000;
/** For requests that are repeated automatically. */
const SHORT_TIMEOUT_MS = 8_000;
/**
 * For the first try of whatever the player does. On a slow line it waits for a free connection behind the pictures and
 * the typeface of the screen, and giving up would only send it back to the end of the queue.
 */
const PATIENT_TIMEOUT_MS = 20_000;
/** The server sends something at least once a second while it answers a free question. */
const STREAM_SILENCE_MS = 10_000;

/** Used where the server gives no Chinese text of its own. */
const MESSAGES: Partial<Record<ApiError['code'], string>> = {
  network: '网络不通。连上之后再试一次。',
  unauthenticated: '你还没有加入这个房间。',
  not_found: '找不到这个房间。房间码可能输错了，或者房间已经过期。',
  rate_limited: '点得太快了，等几秒再试。',
  internal: '服务器出了问题，过一会儿再试。',
};

/** 502–504 come from a proxy whose server is restarting: nobody has looked at the request. */
const CODE_BY_STATUS: Record<number, ApiError['code']> = {
  401: 'unauthenticated', 403: 'unauthenticated', 404: 'not_found', 429: 'rate_limited', 500: 'internal', 502: 'network', 503: 'network', 504: 'network',
};

function failure(code: ApiError['code'], message?: string): { ok: false; error: ApiError } {
  return { ok: false, error: { code, message: message ?? MESSAGES[code] ?? '现在不能这么做。' } };
}

async function refusal(response: Response): Promise<{ ok: false; error: ApiError }> {
  // `issues`: what is wrong with a scenario somebody wanted to import.
  const body = (await response.json().catch(() => null)) as Partial<ActionError & { issues: { message: string }[] }> | null;
  const written = [body?.error, ...(body?.issues ?? []).slice(0, 5).map(issue => issue.message)].filter(Boolean).join('；');
  return failure(body?.code ?? CODE_BY_STATUS[response.status] ?? 'bad_request', /\p{Script=Han}/u.test(written) ? written : undefined);
}

function send(path: string, body: unknown, signal: AbortSignal): Promise<Response> {
  if (body === undefined) return fetch(path, { cache: 'no-store', signal });
  return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
}

/** Milliseconds the clock of the server is ahead of ours. Tablets that never go online drift by minutes. */
let clockOffset = 0;
export const serverNow = (): number => Date.now() + clockOffset;

function readClock(response: Response): void {
  const date = Date.parse(response.headers.get('date') ?? '');
  // The header has whole seconds, cut off.
  if (!Number.isNaN(date)) clockOffset = date + 500 - Date.now();
}

async function request<T>(path: string, { body, timeout = TIMEOUT_MS, signal }: { body?: unknown; timeout?: number; signal?: AbortSignal } = {}): Promise<Reply<T>> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, timeout);
  signal?.addEventListener('abort', stop);
  try {
    const response = await send(path, body, controller.signal);
    readClock(response);
    return response.ok ? { ok: true, data: (await response.json()) as T } : await refusal(response);
  } catch {
    return failure('network');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

// ───────────────────────── before a room is open ─────────────────────────

export async function listCases(): Promise<Reply<CaseCard[]>> {
  const reply = await request<CaseCard[]>('/api/cases');
  if (!reply.ok) return reply;
  return { ok: true, data: reply.data.map(card => ({ ...card, bestRank: keepRecord(card.id, card.bestRank) })) };
}

export interface NewRoom {
  mode: RoomMode;
  caseId: string;
  /** How the player wants to be called. */
  name: string;
  /** Options of the classic mode. */
  classic?: { flowId?: FlowId; autoAdvance?: boolean; customScenario?: unknown };
}

export interface Seat {
  roomId: string;
  /** Five characters. The page of the room is /room/<code>. */
  code: string;
}

/** The seat itself is an httpOnly cookie. */
export function createRoom({ mode, caseId, name, classic }: NewRoom): Promise<Reply<Seat>> {
  return request('/api/room', { body: { mode, caseId, hostName: name, ...classic } });
}

/** Joining twice from the same browser returns to the same seat. */
export function joinRoom(roomId: string, name: string): Promise<Reply<Seat>> {
  return request(`/api/room/${roomId}/join`, { body: { name } });
}

/** `ClassicInvitation`: the shelf at home knows no script that a host has brought along. */
export interface RoomInfo extends Partial<ClassicInvitation> {
  roomId: string;
  code: string;
  mode: RoomMode;
  status: RoomStatus;
  playerCount: number;
  scenarioTitle: string;
  /** Detective mode only. */
  stage?: CaseStage;
  /** Detective mode only. Somebody leads already, though they may have stepped out for a moment. */
  led?: boolean;
  /** The host has sent this player away, and joining again is refused. */
  removed?: boolean;
}

export function findRoom(code: string): Promise<Reply<RoomInfo>> {
  return request(`/api/room/resolve/${encodeURIComponent(code.trim().toUpperCase())}`);
}

// ───────────────────────── inside a room ─────────────────────────

/** Host only. `publicId` as listed in `CaseView.detectives`. */
export function kickPlayer(roomId: string, publicId: string): Promise<Reply<unknown>> {
  return request(`/api/room/${roomId}/kick`, { body: { publicId } });
}

/** A seat in the game after this one. `follow`: in the one that another player has opened, or in none. */
export function playAgain(roomId: string, follow: boolean): Promise<Reply<Seat>> {
  return request(`/api/room/${roomId}/again`, { body: { follow } });
}

/** A `CaseView`, or the `PlayerRoomView` of a classic room. */
export function fetchView<View>(roomId: string, signal: AbortSignal): Promise<Reply<View>> {
  return request(`/api/room/${roomId}/state`, { timeout: SHORT_TIMEOUT_MS, signal });
}

/** Answers a ping of the event stream that this page calls `stream`: somebody is still there. */
export function sayHere(roomId: string, stream: string): void {
  void request(`/api/room/${roomId}/events`, { body: { stream, here: true } });
}

/** …and that the page is put away. A page that is just being closed cannot send anything else. */
export function sayGone(roomId: string, stream: string): void {
  navigator.sendBeacon(`/api/room/${roomId}/events`, JSON.stringify({ stream, here: false }));
}

/** Whatever a player does in a classic room. `move` is the last part of its address. */
export function sendMove<T>(roomId: string, move: string, body: object, timeout?: number): Promise<Reply<T>> {
  return request(`/api/room/${roomId}/${move}`, { body, timeout });
}

export function sendAction(roomId: string, body: CaseRequest, isRepeat = false): Promise<Reply<ActionResponse>> {
  return request(`/api/room/${roomId}/case`, { body, timeout: isRepeat ? SHORT_TIMEOUT_MS : PATIENT_TIMEOUT_MS });
}

/** The events come in while the answer is being written, the reply when it is complete. An error is a reply, not an event. */
export async function sendQuestion(roomId: string, body: AskRequest, on: (event: Exclude<AskEvent, { type: 'error' }>) => void): Promise<Reply<true>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const heard = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), STREAM_SILENCE_MS);
  };
  let answered = false;
  try {
    heard();
    const response = await send(`/api/room/${roomId}/case/ask`, body, controller.signal).catch(() => null);
    if (response && !response.ok) return await refusal(response);
    const reader = response?.body?.getReader();
    const decoder = new TextDecoder();
    let rest = '';
    for (;;) {
      const chunk = await reader?.read().catch(() => undefined);
      if (!chunk || chunk.done) break;
      heard();
      const lines = (rest + decoder.decode(chunk.value, { stream: true })).split('\n');
      rest = lines.pop() ?? '';
      // The comment lines in between only keep the connection alive.
      for (const line of lines.filter(text => text.startsWith('data: '))) {
        const event = JSON.parse(line.slice('data: '.length)) as AskEvent;
        if (event.type === 'error') return failure('internal', event.message);
        answered ||= event.type === 'done' || event.type === 'authored';
        on(event);
      }
    }
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
  return answered ? { ok: true, data: true } : failure('network');
}
