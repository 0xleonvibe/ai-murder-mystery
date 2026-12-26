'use client';

// What the player is told in passing, in two forms. A notice is about something they did or have to know: a slip of paper
// in the corner. News is what the other detectives did: one line on the plate, and whatever has gathered in the meantime
// becomes one line as well. Neither is shown, nor does its time run, while nobody could see it.

import { useEffect } from 'react';
import { create } from 'zustand';

import { linesOf, type Line, type News } from './news.ts';
import { randomId } from './random-id.ts';

export interface Notice {
  id: string;
  text: string;
}

/** Of the notices that come one after the other. */
const MAX_WAITING = 3;
/** So long the plate can be read between two rounds of news. */
const PAUSE_MS = 5000;
/** From one line to the next of the same round, and from the end of a performance to the first word. */
const BREATH_MS = 400;
/** What was up for less than this has not been read, and is said again. */
const NOTICED_MS = 1500;

/** The note on screen, and what to call when it has been there long enough: `<Toast {...useNotice()} />`. */
export const useNotice = create<{ notice: Notice | null; onDone: () => void }>()(() => ({ notice: null, onDone: showNext }));
/** The same for the line about the others. */
export const useNews = create<{ news: Notice | null; onDone: () => void }>()(() => ({ news: null, onDone: rest }));

const written = (text: string): Notice => ({ id: randomId(), text });

// ───────────────────────── when nobody would see it ─────────────────────────

/** 'all': something is played on top of everything. 'news': the screen belongs to something else, a layer for example. */
export type Hush = 'all' | 'news';
const hushes = new Map<symbol, Hush>();
const isHushed = (): boolean => [...hushes.values()].includes('all');

/** Keeps back what would be missed or in the way. The returned function ends it. */
export function hush(what: Hush): () => void {
  const reason = Symbol();
  hushes.set(reason, what);
  if (what === 'all') holdBack();
  silence();
  return () => {
    if (hushes.delete(reason)) setTimeout(speakUp, BREATH_MS);
  };
}

export function useHush(what: Hush | false): void {
  useEffect(() => (what ? hush(what) : undefined), [what]);
}

function speakUp(): void {
  if (!useNotice.getState().notice) showNext();
  tellNext();
}

// ───────────────────────── notices ─────────────────────────

let waiting: Notice[] = [];
let shownAt = 0;

function showNext(): void {
  shownAt = Date.now();
  useNotice.setState({ notice: (isHushed() ? undefined : waiting.shift()) ?? null });
}

/** Says something at once. What is waiting goes on afterwards. */
export function notify(text: string): void {
  waiting.unshift(written(text));
  showNext();
}

/** Says these one after the other, when nothing else is on screen. */
export function announce(texts: readonly string[]): void {
  waiting = [...waiting, ...texts.map(written)].slice(-MAX_WAITING);
  if (!useNotice.getState().notice) showNext();
}

function holdBack(): void {
  const { notice } = useNotice.getState();
  if (!notice) return;
  if (Date.now() - shownAt < NOTICED_MS) waiting.unshift(notice);
  useNotice.setState({ notice: null });
}

// ───────────────────────── news ─────────────────────────

let untold: News[] = [];
/** What is left of this round. The first one is on screen. */
let round: Line[] = [];
let saidAt = 0;
let pause: ReturnType<typeof setTimeout> | undefined;

export function tell(news: readonly News[]): void {
  untold.push(...news);
  tellNext();
}

function tellNext(): void {
  if (pause !== undefined || useNews.getState().news || hushes.size) return;
  if (!round.length) {
    round = linesOf(untold);
    untold = [];
  }
  if (!round.length) return;
  saidAt = Date.now();
  useNews.setState({ news: written(round[0].text) });
}

function rest(): void {
  round.shift();
  useNews.setState({ news: null });
  pause = setTimeout(() => {
    pause = undefined;
    tellNext();
  }, round.length ? BREATH_MS : PAUSE_MS);
}

/** Whatever has not been read goes back to the rest, and becomes one line with what is still to come. */
function silence(): void {
  if (useNews.getState().news && Date.now() - saidAt >= NOTICED_MS) round.shift();
  untold.unshift(...round.flatMap(({ news }) => news));
  round = [];
  useNews.setState({ news: null });
}

/** Called by the stores when a room is opened or left. */
export function clearNotices(): void {
  waiting = [];
  showNext();
  clearTimeout(pause);
  pause = undefined;
  untold = [];
  round = [];
  useNews.setState({ news: null });
}
