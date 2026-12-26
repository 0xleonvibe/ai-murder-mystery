'use client';

// The one place where a classic room lives in the browser: its newest view, what is being said right now, and everything
// a player can do. Screens read with the hooks and never talk to the server themselves.

import { create } from 'zustand';

import type { RoomEvent } from '@/lib/realtime/room-bus';
import type { ClueView, GamePhase, PlayerRoomView, PublicMessage } from '@/types/game';

import { sendMove } from '../api.ts';
import { announce, clearNotices, notify } from '../feed.ts';
import { randomId } from '../random-id.ts';
import { syncRoom, type Connection, type RoomSync } from '../room-sync.ts';
import { newsBetween } from './news.ts';

/** Somebody who is talking: the line grows until the finished message takes its place. */
export interface Speaking {
  id: string;
  characterId: string;
  /** Empty as long as there is nothing to show. */
  text: string;
}

interface HeardLine extends Speaking {
  /** Nothing of it was missed so far. After a gap the line stays as it is: half a sentence may say something else. */
  isWhole: boolean;
}

/** The conversation everybody hears. Private ones go by the id of the other character. */
export const TABLE = 'table';

/** A line of this player that is still on its way to the others. */
export interface Outgoing {
  /** The room keeps the message under the same id, and does not take it twice. */
  id: string;
  to: string;
  text: string;
}

interface RoomStore {
  connection: Connection;
  view: PlayerRoomView | null;
  /** Messages the stream brought ahead of the view. */
  live: readonly PublicMessage[];
  speaking: readonly HeardLine[];
  outgoing: readonly Outgoing[];
  /** What has been typed and not sent, by conversation. */
  drafts: Readonly<Record<string, string>>;
  /** Names of the requests under way. */
  busy: readonly string[];
  /** What was said last at the table gets no answer: those nobody plays have been asked too much in a short time. */
  unanswered: boolean;
}

interface Room {
  id: string;
  sync: RoomSync;
}

const CLOSED: RoomStore = {
  connection: 'loading', view: null, live: [], speaking: [], outgoing: [], drafts: {}, busy: [], unanswered: false,
};

/** A private question is answered in the words of a character, who takes a while. */
const ANSWER_MS = 150_000;
/** Whoever falls silent in the middle of a line has been cut off, and the end of it will not come. */
const CUT_OFF_MS = 30_000;

export const useRoomStore = create<RoomStore>()(() => CLOSED);
const cutOff = new Map<string, ReturnType<typeof setTimeout>>();
let room: Room | null = null;

// ───────────────────────── reading ─────────────────────────

export const useConnection = (): Connection => useRoomStore(state => state.connection);

/** For everything inside the room, which is only on screen while there is a view. */
export function useRoom(): PlayerRoomView {
  const view = useRoomStore(state => state.view);
  if (!view) throw new Error('useRoom needs an open room');
  return view;
}

/** There is something to look at. Whoever has just lost the seat still holds the last view. */
export const useHasView = (): boolean => useRoomStore(({ view }) => view !== null);
export const useLive = (): readonly PublicMessage[] => useRoomStore(state => state.live);
export const useSpeaking = (): readonly Speaking[] => useRoomStore(state => state.speaking);
export const useOutgoing = (): readonly Outgoing[] => useRoomStore(state => state.outgoing);
export const useUnanswered = (): boolean => useRoomStore(state => state.unanswered);
export const useBusy = (name: string): boolean => useRoomStore(state => state.busy.includes(name));

export function useDraft(to: string): [string, (text: string) => void] {
  const text = useRoomStore(state => state.drafts[to] ?? '');
  return [text, next => setDraft(to, next)];
}

function setDraft(to: string, text: string): void {
  useRoomStore.setState(({ drafts }) => ({ drafts: { ...drafts, [to]: text } }));
}

// ───────────────────────── opening and leaving ─────────────────────────

/** Opens a room and closes the one before. Call it again after joining: it starts from the beginning. */
export function connect(roomId: string): void {
  disconnect();
  room = {
    id: roomId,
    sync: syncRoom<PlayerRoomView>(roomId, {
      rev: () => useRoomStore.getState().view?.room.rev ?? -1,
      onView: receive,
      onEvent: hear,
      onGap: () => useRoomStore.setState(({ speaking }) => ({ speaking: speaking.map(line => ({ ...line, isWhole: false })) })),
      onConnection: connection => useRoomStore.setState({ connection }),
    }),
  };
}

export function disconnect(): void {
  room?.sync.close();
  room = null;
  hush();
  clearNotices();
  useRoomStore.setState(CLOSED);
}

function receive(view: PlayerRoomView): void {
  const { view: before, live, speaking, outgoing } = useRoomStore.getState();
  const { groupChatHistory, yourPrivateChats } = view.room;
  const recorded = new Set([groupChatHistory, ...Object.values(yourPrivateChats)].flat().map(({ id }) => id));
  const isNews = ({ id }: { id: string }) => !recorded.has(id);
  useRoomStore.setState({ view, live: live.filter(isNews), outgoing: outgoing.filter(isNews) });
  // The end of a line can get lost with the stream.
  for (const { id } of speaking) if (recorded.has(id)) fallSilent(id);
  if (before) announce(newsBetween(before, view));
}

// ───────────────────────── listening ─────────────────────────

/** Returns whether the state has to be fetched. What is said at the table comes along whole. */
function hear(event: RoomEvent): boolean {
  switch (event.type) {
    case 'group_message':
      arrive(event.message);
      return false;
    case 'npc_start':
      speak({ id: event.messageId, characterId: event.characterId, text: '', isWhole: true });
      return false;
    case 'npc_chunk': {
      const { messageId: id, characterId, text } = event;
      const line = useRoomStore.getState().speaking.find(known => known.id === id) ?? { id, characterId, text: '', isWhole: false };
      speak(line.isWhole ? { ...line, text: line.text + text } : line);
      return false;
    }
    case 'npc_done':
      fallSilent(event.messageId);
      arrive(event.message);
      return false;
    case 'npc_error':
      fallSilent(event.messageId);
      notify('有人张了张嘴，没说出来。再问一次试试。');
      return false;
    case 'npc_busy':
      useRoomStore.setState({ unanswered: true });
      return false;
    case 'phase_change':
    case 'reveal':
      hush();
      return true;
    default:
      return true;
  }
}

function arrive(message: PublicMessage): void {
  if (!message.content) return;
  const isAnother = ({ id }: { id: string }) => id !== message.id;
  useRoomStore.setState(({ live, outgoing }) => ({ live: [...live.filter(isAnother), message], outgoing: outgoing.filter(isAnother), unanswered: false }));
}

/** `line` as it is by now. */
function speak(line: HeardLine): void {
  const { id } = line;
  clearTimeout(cutOff.get(id));
  cutOff.set(id, setTimeout(() => fallSilent(id), CUT_OFF_MS));
  useRoomStore.setState(({ speaking }) => ({
    speaking: speaking.some(known => known.id === id) ? speaking.map(known => (known.id === id ? line : known)) : [...speaking, line],
    unanswered: false,
  }));
}

function fallSilent(id: string): void {
  clearTimeout(cutOff.get(id));
  cutOff.delete(id);
  useRoomStore.setState(({ speaking }) => ({ speaking: speaking.filter(line => line.id !== id) }));
}

/** Whatever was going on at the table is over. */
function hush(): void {
  for (const id of cutOff.keys()) fallSilent(id);
  useRoomStore.setState({ unanswered: false });
}

// ───────────────────────── talking ─────────────────────────

const nextView = (): Promise<void> => new Promise(resolve => {
  const stop = useRoomStore.subscribe((now, before) => {
    if (now.view === before.view) return;
    stop();
    resolve();
  });
});

function isHeard({ id, to }: Outgoing): boolean {
  const { view, live } = useRoomStore.getState();
  const recorded = to === TABLE ? view?.room.groupChatHistory : view?.room.yourPrivateChats[to];
  return [...recorded ?? [], ...live].some(message => message.id === id);
}

/** Shows the line at once. When it does not get through, the words go back to where they were typed. */
async function deliver(to: string, text: string, move: string, body: object, timeout?: number): Promise<void> {
  const opened = room;
  if (!opened) return;
  const line: Outgoing = { id: randomId(), to, text };
  useRoomStore.setState(({ outgoing }) => ({ outgoing: [...outgoing, line] }));
  setDraft(to, '');
  const reply = await sendMove(opened.id, move, { ...body, id: line.id }, timeout);
  // Lost answers are common on the road. The room knows whether the line was heard, as soon as it can be asked.
  if (!(await opened.sync.refresh()) && !reply.ok) await nextView();
  if (opened !== room || reply.ok || isHeard(line)) return;
  useRoomStore.setState(({ outgoing }) => ({ outgoing: outgoing.filter(({ id }) => id !== line.id) }));
  if (!useRoomStore.getState().drafts[to]) setDraft(to, text);
  notify(reply.error.message);
}

export const say = (text: string): Promise<void> => deliver(TABLE, text, 'group-chat', { message: text });

export function whisper(characterId: string, text: string): Promise<void> {
  return deliver(characterId, text, 'private-chat', { targetCharacterId: characterId, message: text }, ANSWER_MS);
}

// ───────────────────────── acting ─────────────────────────

/**
 * Sends an action once, however often it is tapped, and waits until the room shows its effect. null: it failed, and the
 * player has been told why. `silent` is for what no player has asked for.
 */
async function act<T>(name: string, move: string, body: object, { silent = false } = {}): Promise<T | null> {
  const opened = room;
  if (!opened || useRoomStore.getState().busy.includes(name)) return null;
  useRoomStore.setState(({ busy }) => ({ busy: [...busy, name] }));
  const reply = await sendMove<T>(opened.id, move, body);
  await opened.sync.refresh();
  if (opened !== room) return null;
  useRoomStore.setState(({ busy }) => ({ busy: busy.filter(other => other !== name) }));
  if (reply.ok) return reply.data;
  // stale_phase: somebody else was faster, and the room is where this was meant to lead.
  if (!silent && reply.error.code !== 'stale_phase') notify(reply.error.message);
  return null;
}

/** Asks those nobody plays to say something when the table has gone quiet. */
export const invite = (): Promise<unknown> => act('invite', 'group-chat', { nudge: true });

export const start = (): Promise<unknown> => act('start', 'start', {});
export const kick = (publicId: string): Promise<unknown> => act(`kick:${publicId}`, 'kick', { publicId });

/** Host only. `force`: does not wait for the votes that are still missing. */
export function advance(from: GamePhase, force = false): Promise<unknown> {
  return act('advance', 'advance', { expectedPhase: from, force });
}

/** Time is up. Every player's page says so, and the server listens to the first one. */
export const advanceByClock = (from: GamePhase): Promise<unknown> => act('advance', 'advance', { expectedPhase: from, auto: true }, { silent: true });

/** null: nothing was searched, and the player has been told why. */
export async function search(placeId: string): Promise<readonly ClueView[] | null> {
  const reply = await act<{ result: { newlyFound: ClueView[] } }>('search', 'investigate', { locationId: placeId });
  return reply && reply.result.newlyFound;
}

export async function present(clueId: string): Promise<boolean> {
  return (await act('present', 'present-clue', { clueId })) !== null;
}

export async function vote(characterId: string): Promise<boolean> {
  return (await act('vote', 'vote', { accusedCharacterId: characterId })) !== null;
}
