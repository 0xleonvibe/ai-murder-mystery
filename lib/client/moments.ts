'use client';

// One queue for everything that is played on top of the screens: lines, effects, new cards, new places, tips, the
// change of stage and the ending. Screens put outcomes in with `present`; the one performance layer of the room takes
// moments out with `useMoment`.

import { useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

import type { ActionOutcome, CardView, CaseAction, CaseStage, DialogueLine, EndingId, Id } from '@/types/case';

import { hush, type Hush } from './feed.ts';
import { getSettings } from './settings.ts';
import { noteTold, wasTold } from './tips.ts';

/** `id` is a different one every time, for React keys: two moments of the same kind can follow each other. */
export type Moment = Part & { id: number };

type Part =
  | { kind: 'lines'; lines: DialogueLine[] }
  /** `action` is what the player did: it names the statement, the cards, the question or the round involved. */
  | { kind: 'effect'; effect: 'breakthrough' | 'linked' | 'solved' | 'refuted' | 'credibility_lost' | 'miss'; action: CaseAction }
  | { kind: 'cards'; cards: CardView[] }
  | { kind: 'scenes'; scenes: { id: Id; name: string }[] }
  | { kind: 'tip'; text: string }
  /** `swap` puts the new stage on the screen underneath, once the curtain is closed. Not called: it happens at the end. */
  | { kind: 'stage'; from: CaseStage; to: CaseStage; swap: () => void }
  | { kind: 'ending'; ending: EndingId; swap: () => void };

/** What came of something the player did, and what that was. `id` is a different one every time, for React keys. */
export type Outcome = ActionOutcome & { id: string; action: CaseAction };

/** The room has moved on to a stage the screens do not show yet. They do after `swap`, which can be repeated. */
export interface StageChange {
  from: CaseStage;
  to: CaseStage;
  ending?: EndingId;
  /** Who leads the room, and so has taken everybody there: 「你」 if the player has done it in another window. */
  leader: string;
  /** Something the player did has not been answered yet, and may still bring lines that belong to the old stage. */
  isEarly: boolean;
  swap: () => void;
}

/** What `present` puts into the queue. 'stage' = the place for a change of stage, functions are steps nobody sees. */
type Cue = Part | 'stage' | (() => void);

interface Playing {
  moment: Moment | null;
  /** Something was said that has not been presented yet. The stage does not change before that. */
  unheard: boolean;
  /** A change of stage that would come now, if the player were not in the middle of something, see `useHold`. */
  held: StageChange | null;
  /** This moment is over. Lines: all of them. */
  done: () => void;
  /** Ends this moment and drops everything behind it, except for a change of stage. */
  skip: () => void;
}

/** For the performance layer. */
export const useMoment = create<Playing>()(() => ({
  moment: null,
  unheard: false,
  held: null,
  done: () => {},
  skip: () => {
    queue = queue.filter(cue => typeof cue === 'function');
    useMoment.getState().done();
  },
}));

/** For screens that start something by themselves: true while something is playing on top of them, or just about to. */
export function usePlaying(): boolean {
  return useMoment(({ moment, unheard }) => moment !== null || unheard);
}

/**
 * What is said in passing waits from the very moment on in which something begins to play, and nothing at all is said
 * around a change of stage. News waits as well while the player is told that the others have gone on.
 */
let quiet: { what: Hush; end: () => void } | null = null;
useMoment.subscribe(({ moment, unheard, held }) => {
  const what = moment?.kind === 'stage' || moment?.kind === 'ending' ? 'all' : moment || unheard || held ? 'news' : null;
  if (what === (quiet?.what ?? null)) return;
  const before = quiet;
  quiet = what && { what, end: hush(what) };
  before?.end();
});

/** What an improvised answer takes to read, and a little more than <Speech> takes for it at its slowest. */
const READING_MS = 2000;
const READING_MS_PER_CHARACTER = 120;
/** Whoever has not touched anything for so long is not in the middle of anything, but away. */
const AWAY_MS = 90_000;

/** Asks the case store whether a change of stage is due. null outside a room. */
let stageChange: (() => StageChange | null) | null = null;
let queue: Cue[] = [];
let count = 0;
/** Outcomes whose lines are not over yet, by id. The stage does not change before. */
const untold = new Set<string>();
/** Runs while an improvised answer is being read. The stage does not change in the meantime. */
let reading: ReturnType<typeof setTimeout> | undefined;
/** What the player is in the middle of. The stage does not change before, unless they `follow`. */
const holds = new Set<symbol>();

/**
 * Plays an outcome and resolves when it is over: lines, effect, new cards, new places, tip. While something is playing,
 * the next outcome waits. A change of stage comes first when the outcome itself opens the new stage, otherwise after
 * everything that waits. `skipLines`: they are on the screen already.
 */
export function present(outcome: Outcome | null, { skipLines = false }: { skipLines?: boolean } = {}): Promise<void> {
  if (!outcome || !stageChange) return Promise.resolve();
  return new Promise(resolve => {
    queue.push(...cuesOf(outcome, skipLines), resolve);
    wakeMoments();
  });
}

/**
 * For a screen that plays the lines of its own actions, used like `useState`. Whatever else came of an action is
 * presented as soon as its outcome is replaced or set to null, or at once if it has no lines. The same happens when the
 * player leaves the screen in the middle of the lines, or before the reply is there: nothing is lost, and no change of
 * stage waits for ever. null also says that an improvised answer has been read.
 */
export function useOwnLines(): [Outcome | null, (outcome: Outcome | null) => void] {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      finishReading();
    };
  }, []);
  useEffect(() => () => { void present(outcome, { skipLines: true }); }, [outcome]);
  const play = useCallback((next: Outcome | null) => {
    if (!here.current || next?.lines.length === 0) {
      void present(next);
      return;
    }
    if (next) untold.add(next.id); // once more, if its effect has been presented before its lines
    else finishReading();
    setOutcome(next);
  }, []);
  return [outcome, play];
}

/**
 * The player is in the middle of something that a change of stage would take away, as long as `what` is set: a cutscene,
 * a question half written, a piece of evidence in the hand. If somebody else moves the room on meanwhile, this player
 * hears of it and may finish first, unless they have gone away. With `atMostMs` only that long after `what` has last
 * changed, for things people leave lying around.
 */
export function useHold(what: unknown, atMostMs?: number): void {
  useEffect(() => {
    if (!what) return;
    const letGo = hold();
    const timer = atMostMs === undefined ? undefined : setTimeout(letGo, atMostMs);
    return () => {
      clearTimeout(timer);
      letGo();
    };
  }, [what, atMostMs]);
}

export function hold(): () => void {
  const mine = Symbol();
  holds.add(mine);
  // Not at once: whoever types a letter lets go and takes hold again within one step.
  return () => { if (holds.delete(mine)) queueMicrotask(wakeMoments); };
}

/** Goes after the others, whatever the player was in the middle of. false: nobody has gone on. */
export function follow(): boolean {
  if (!useMoment.getState().held) return false;
  holds.clear();
  wakeMoments();
  return true;
}

let away: ReturnType<typeof setTimeout> | undefined;

function setHeld(held: StageChange | null): void {
  const wasHeld = useMoment.getState().held !== null;
  useMoment.setState({ held });
  if (wasHeld === (held !== null)) return;
  clearTimeout(away);
  if (held) isHere();
  for (const touch of ['pointerdown', 'keydown']) window[held ? 'addEventListener' : 'removeEventListener'](touch, isHere, true);
}

function isHere(): void {
  clearTimeout(away);
  away = setTimeout(follow, AWAY_MS);
}

function cuesOf(outcome: Outcome, skipLines: boolean): Cue[] {
  const ends = Boolean(stageChange?.()?.ending);
  // The answer of somebody accused by mistake is a part of the epilogue, where the whole room gets to read it.
  const silent = skipLines || (ends && outcome.action.type === 'accuse');
  const effect = effectOf(outcome);
  const cues: Cue[] = [];
  if (outcome.lines.length && !silent) cues.push({ kind: 'lines', lines: outcome.lines });
  if (effect) cues.push({ kind: 'effect', effect, action: outcome.action });
  cues.push(() => {
    untold.delete(outcome.id);
    useMoment.setState({ unheard: untold.size > 0 });
  });
  if (outcome.gained.length) cues.push({ kind: 'cards', cards: outcome.gained });
  if (outcome.unlockedScenes.length) cues.push({ kind: 'scenes', scenes: outcome.unlockedScenes });
  const { tip } = outcome;
  if (tip && getSettings().tips && !wasTold(tip.key)) cues.push({ kind: 'tip', text: tip.text }, () => noteTold(tip.key));
  return outcome.effect === 'stage' && !ends ? ['stage', ...cues] : cues;
}

function effectOf({ effect, result, action }: Outcome) {
  // A hint is nothing but its line, and a change of stage is a moment of its own.
  if (effect) return effect === 'hint' || effect === 'stage' ? undefined : effect;
  // A card nobody reacts to and 「方向对了，还差点什么」 are misses as well, but not mistakes.
  return result === 'miss' && (action.type === 'link' || action.type === 'conclude') ? 'miss' : undefined;
}

/**
 * A change of stage that no outcome opens, most often because somebody else caused it, comes when nothing is left to be
 * played, told, read, answered or finished. Whoever has been waiting for `present` goes on first: that can bring more
 * lines.
 */
function playNext(): void {
  const wasWaiting = queue.length > 0;
  for (let cue = queue.shift(); cue; cue = queue.shift()) {
    const part = cue === 'stage' ? curtain() : typeof cue === 'function' ? cue() : cue;
    if (part) return play(part);
  }
  const next = stageChange?.() ?? null;
  const isQuiet = !untold.size && !reading && !next?.isEarly;
  setHeld(isQuiet && holds.size ? next : null);
  const change = isQuiet && !holds.size ? curtain() : null;
  if (!change || !wasWaiting) return play(change);
  const { moment } = useMoment.getState();
  queueMicrotask(() => { if (moment === useMoment.getState().moment) playNext(); });
}

/** The change of stage as something to play, if one is due. */
function curtain(): Part | null {
  const change = stageChange?.();
  if (!change) return null;
  const { from, to, ending, swap } = change;
  return ending ? { kind: 'ending', ending, swap } : { kind: 'stage', from, to, swap };
}

function play(part: Part | null): void {
  count += 1;
  const moment = part && { ...part, id: count };
  useMoment.setState({
    moment,
    done: () => {
      // Animations may report their end late, or twice.
      if (!moment || moment !== useMoment.getState().moment) return;
      if (moment.kind === 'stage' || moment.kind === 'ending') moment.swap();
      playNext();
    },
  });
}

// ───────────────────────── for the case store ─────────────────────────

/** Called before a screen gets an outcome that says something about the stage on screen. */
export function expectLines(outcomeId: string): void {
  untold.add(outcomeId);
  useMoment.setState({ unheard: true });
}

/** Called with an improvised answer, which is on the screen without being an outcome. */
export function giveTimeToRead(text: string): void {
  clearTimeout(reading);
  reading = setTimeout(finishReading, READING_MS + text.length * READING_MS_PER_CHARACTER);
}

/** Called when the player goes on to something else. */
export function finishReading(): void {
  if (!reading) return;
  clearTimeout(reading);
  reading = undefined;
  wakeMoments();
}

/** Starts playing, unless something is on already. */
export function wakeMoments(): void {
  if (!useMoment.getState().moment) playNext();
}

/** Empties the queue when a room is opened or left. Everybody who still waits for `present` is let go. */
export function resetMoments(next: (() => StageChange | null) | null): void {
  const steps = queue.filter(cue => typeof cue === 'function');
  stageChange = next;
  queue = [];
  untold.clear();
  clearTimeout(reading);
  reading = undefined;
  play(null);
  steps.forEach(step => step());
  setHeld(null);
  useMoment.setState({ unheard: false });
}
