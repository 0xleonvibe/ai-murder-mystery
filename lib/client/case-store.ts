'use client';

// The one place where a detective room lives in the browser: its newest view, the state of the connection, and the two
// ways to change something, `act` and `askFreely`. Screens read with the hooks and never talk to the server themselves.

import { create } from 'zustand';

import type { ActionResponse, AskEvent, AskRequest, CaseAction, CaseView } from '@/types/case';

import { wait } from '../math.ts';
import { sendAction, sendQuestion, type Reply } from './api.ts';
import { DOUBLE_TAP_MS } from './double-tap.ts';
import { clearNotices, notify, tell } from './feed.ts';
import { expectLines, finishReading, follow, giveTimeToRead, resetMoments, wakeMoments, type Outcome, type StageChange } from './moments.ts';
import { leadBetween, newsBetween } from './news.ts';
import { randomId } from './random-id.ts';
import { keepRecord } from './records.ts';
import { syncRoom, type Connection, type RoomSync } from './room-sync.ts';
import { hostOf } from './view.ts';

interface CaseStore {
  connection: Connection;
  /** What the screens show. A new stage only gets here once its moment is played, see `stageChange`. */
  view: CaseView | null;
  /** What the player has done and the server has not answered yet. */
  pending: readonly Pending[];
}

interface Pending {
  /** The same for the same action or question. */
  key: string;
  isQuestion: boolean;
}

interface Room {
  id: string;
  sync: RoomSync;
  /** The newest view. The screens may be behind it, see `catchUp` and `stageChange`. */
  latest: CaseView | null;
  /** The view up to which the player knows what the others have done. */
  told: CaseView | null;
  /** The request ids of what was given up, by what it was. See `deliver`. */
  unanswered: Map<string, string>;
}

const CLOSED: CaseStore = { connection: 'loading', view: null, pending: [] };
const RESEND_AFTER_MS = [500, 1500];
/** The server gives the model 15 s and then falls back to an authored line. */
const ASK_AGAIN_AFTER_MS = [500, 1500, 3000, 5000, 5000];

export const useCaseStore = create<CaseStore>()(() => CLOSED);
let room: Room | null = null;
let lastTap = { key: '', at: 0 };

// ───────────────────────── reading ─────────────────────────

export function useCase(): CaseView | null {
  return useCaseStore(state => state.view);
}

export function useConnection(): Connection {
  return useCaseStore(state => state.connection);
}

/** True while this very action is under way. Without an action: while anything is, free questions included. */
export function usePending(action?: CaseAction): boolean {
  return useCaseStore(({ pending }) => (action ? pending.some(({ key }) => key === keyOf(action)) : pending.length > 0));
}

// ───────────────────────── opening and leaving ─────────────────────────

/** Opens a room and closes the one before. Call it again after `joinRoom`: it starts from the beginning. */
export function connect(roomId: string): void {
  disconnect();
  const opened: Room = {
    id: roomId,
    latest: null,
    told: null,
    unanswered: new Map(),
    sync: syncRoom<CaseView>(roomId, {
      rev: () => opened.latest?.rev ?? -1,
      onView: view => receive(opened, view),
      onConnection: connection => useCaseStore.setState({ connection }),
    }),
  };
  room = opened;
  resetMoments(() => stageChange(opened));
}

export function disconnect(): void {
  if (!room) return;
  room.sync.close();
  room = null;
  resetMoments(null);
  clearNotices();
  useCaseStore.setState(CLOSED);
}

/** Views come from several requests that can overtake each other, or outlive the room they belong to. */
function receive(opened: Room, view: CaseView): void {
  if (opened !== room || (opened.latest && view.rev < opened.latest.rev)) return;
  opened.latest = view;
  const rank = view.epilogue?.truth?.score.rank;
  if (rank) keepRecord(view.case.id, rank);
  catchUp(opened);
}

/**
 * Puts the newest view on the screens and says what the others have done. Not while an action of the player is waiting for
 * its answer: what became of it may be in there already, and it has to be played before it is seen.
 */
function catchUp(opened: Room): void {
  const { latest, told } = opened;
  if (!latest || useCaseStore.getState().pending.some(({ isQuestion }) => !isQuestion)) return;
  opened.told = latest;
  show(latest);
  // Whatever plays first keeps the rest back.
  wakeMoments();
  if (!told) return;
  const lead = leadBetween(told, latest);
  if (lead?.isMine) notify(lead.text);
  tell(newsBetween(told, latest));
}

/** A new stage is not simply shown: see `stageChange`. */
function show(view: CaseView): void {
  const { view: shown } = useCaseStore.getState();
  if (!shown || (shown.stage === view.stage && shown.rev <= view.rev)) useCaseStore.setState({ view });
}

/**
 * When the room has moved on to another stage, the screens keep the last view of the old one until the change is played.
 * Nothing has to be remembered for that: a change is due as long as the newest view and the one on screen differ.
 */
function stageChange(opened: Room): StageChange | null {
  const { view: shown, pending } = useCaseStore.getState();
  const next = opened.latest;
  if (!shown || !next || next.stage === shown.stage) return null;
  const host = hostOf(next.detectives);
  return {
    from: shown.stage,
    to: next.stage,
    ending: next.epilogue?.ending,
    leader: (host?.isSelf ? '你' : host?.name) ?? '',
    isEarly: pending.length > 0,
    swap: () => {
      if (opened !== room || useCaseStore.getState().view?.stage !== shown.stage) return;
      // If the room has moved on once more by now, that is the next change.
      useCaseStore.setState({ view: opened.latest?.stage === next.stage ? opened.latest : next });
    },
  };
}

// ───────────────────────── acting ─────────────────────────

/** The same for the same action, in whatever order its fields were written. */
function keyOf(action: CaseAction): string {
  return JSON.stringify(action, Object.keys(action).sort());
}

/**
 * Sends what the player did and updates the view. The outcome has to go to `present` or `useOwnLines`. null: there is
 * nothing to play, because this was a double tap, or because it failed; in that case the player has been told. Or because
 * the others have gone on: then nothing can be done here any more, and the player goes after them.
 */
export async function act(action: CaseAction): Promise<Outcome | null> {
  if (follow()) return null;
  return perform({ key: keyOf(action), isQuestion: false }, RESEND_AFTER_MS, async (opened, requestId, isRepeat) => {
    const reply = await sendAction(opened.id, { requestId, action }, isRepeat);
    return reply.ok ? { ok: true, data: accept(opened, reply.data, action) } : reply;
  });
}

/**
 * Order: `authored` | (`emotion` | `delta`)* `done` [`authored`]. `done.entry.text` replaces everything streamed so far.
 * `authored`: the case has an answer to this question. Treat `response.outcome` like one of `act`.
 */
export type AnswerEvent =
  | Exclude<AskEvent, { type: 'authored' | 'error' }>
  | { type: 'authored'; topicId: string; response: { outcome: Outcome; view: CaseView } };

/**
 * Asks something in the player's own words, or shows a card nobody has an authored reaction to. Resolves when the answer
 * is complete. false: it did not get through and the player has been told, so the text should stay in the input.
 */
export async function askFreely(question: Omit<AskRequest, 'requestId'>, on: (event: AnswerEvent) => void): Promise<boolean> {
  if (follow()) return false;
  const answered = await perform({ key: JSON.stringify(question), isQuestion: true }, ASK_AGAIN_AFTER_MS, (opened, requestId) => (
    sendQuestion(opened.id, { requestId, ...question }, event => {
      if (opened !== room) return;
      if (event.type === 'done') {
        receive(opened, event.view);
        giveTimeToRead(event.entry.text);
      }
      on(event.type !== 'authored' ? event : {
        ...event, response: { ...event.response, outcome: accept(opened, event.response, { type: 'ask', topicId: event.topicId }) },
      });
    })
  ));
  return Boolean(answered);
}

function accept(opened: Room, { outcome, view }: ActionResponse, action: CaseAction): Outcome {
  const id = randomId();
  if (opened === room) {
    const opensStage = outcome.effect === 'stage' && view.stage !== 'epilogue';
    if (outcome.lines.length && !opensStage) expectLines(id);
    show(view);
    receive(opened, view);
  }
  return { ...outcome, id, action };
}

type Send<T> = (opened: Room, requestId: string, isRepeat: boolean) => Promise<Reply<T>>;

/** One thing the player does, from the tap to the answer. */
async function perform<T>(what: Pending, pauses: readonly number[], send: Send<T>): Promise<T | null> {
  const { key } = what;
  const opened = room;
  const now = Date.now();
  if (!opened || useCaseStore.getState().pending.some(other => other.key === key) || (lastTap.key === key && now - lastTap.at < DOUBLE_TAP_MS)) return null;
  lastTap = { key, at: now };

  useCaseStore.setState(({ pending }) => ({ pending: [...pending, what] }));
  finishReading();
  const reply = await deliver(opened, key, pauses, send);
  if (opened !== room) return null;
  useCaseStore.setState(({ pending }) => ({ pending: pending.filter(other => other !== what) }));
  catchUp(opened);
  if (reply.ok) return reply.data;

  notify(reply.error.message);
  // The screen is often behind when the server says no, for example because a teammate was faster.
  void opened.sync.refresh();
  return null;
}

/**
 * Repeats a request under the same id while nobody answers. The server does it once and gives its first answer again, so
 * nothing that was paid for or found gets lost. The id is even kept for when the player tries again by hand. As soon as
 * something else has been answered, the screen shows what became of it, and doing the same is meant as a new request.
 */
async function deliver<T>(opened: Room, key: string, pauses: readonly number[], send: Send<T>): Promise<Reply<T>> {
  const requestId = opened.unanswered.get(key) ?? randomId();
  for (let attempt = 0; ; attempt += 1) {
    const reply = await send(opened, requestId, attempt > 0);
    // A repeat can find the server still busy with the first one.
    const isAnswered = reply.ok || !(reply.error.code === 'network' || (attempt > 0 && reply.error.code === 'rate_limited'));
    if (isAnswered) opened.unanswered.clear();
    if (isAnswered || opened !== room) return reply;
    if (attempt === pauses.length) {
      opened.unanswered.set(key, requestId);
      return reply;
    }
    // Shows the player right away when it is the whole connection that is gone.
    void opened.sync.refresh();
    await wait(pauses[attempt]);
  }
}
