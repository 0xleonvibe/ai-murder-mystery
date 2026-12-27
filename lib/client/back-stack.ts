// The screens of the investigation as entries of the browser's history. The open screen is written into the address, so
// that a reload or a link leads to the same place, and every step is an entry, so that the back key and the edge swipe
// work: whatever is played or said → layer → previous screen → map → home page.
//
// It stands behind the `#` and not in the query. Next takes the query for a part of the page: on the way back to an entry
// from before a reload it would load the whole page again, and without a connection end on an error page.

import type { CaseView, Id } from '@/types/case';

import { useCaseStore } from './case-store.ts';
import { DOUBLE_TAP_MS } from './double-tap.ts';
import { useMoment } from './moments.ts';

const FILE_TABS = ['evidence', 'statements', 'people', 'timeline'] as const;
export type FileTab = (typeof FILE_TABS)[number];

type NoParams = { id?: undefined };

export interface ScreenParams {
  map: NoParams;
  scene: { id: Id };
  talk: NoParams;
  person: { id: Id };
  file: { tab?: FileTab; id?: Id };
  board: { id?: Id };
  help: NoParams;
}
export type Screen = keyof ScreenParams;

/** `layers` are the ids of what lies on top of the screen, from bottom to top. */
export type Place = { [S in Screen]: { screen: S; params: ScreenParams[S] } }[Screen] & { layers: readonly string[] };

/** The start of the investigation, and what is shown instead of a place that does not exist. */
export const MAP: Place = { screen: 'map', params: {}, layers: [] };

// ───────────────────────── addresses ─────────────────────────

export function readPlace(hash: string): Place {
  const query = new URLSearchParams(hash.slice(1));
  const layers = query.getAll('l');
  const id = query.get('id') ?? undefined;
  const screen = query.get('s');
  switch (screen) {
    case 'scene':
    case 'person':
      return id ? { screen, params: { id }, layers } : MAP;
    case 'file':
      return { screen, params: { tab: FILE_TABS.find(tab => tab === query.get('tab')), id }, layers };
    case 'board':
      return { screen, params: { id }, layers };
    case 'talk':
    case 'help':
      return { screen, params: {}, layers };
    default:
      return { ...MAP, layers };
  }
}

/** The same text for the same place, in whatever order its parameters were given. */
function addressOf({ screen, params, layers }: Place): string {
  const { tab, id }: ScreenParams['file'] = params;
  const query = new URLSearchParams();
  if (screen !== 'map') query.set('s', screen);
  if (tab) query.set('tab', tab);
  if (id) query.set('id', id);
  for (const layer of layers) query.append('l', layer);
  const text = query.toString();
  return text && `#${text}`;
}

/** A link can be older than the room, or name something that is still locked. */
export function exists({ screen, params }: Place, view: CaseView | null): boolean {
  if (!view) return true;
  if (screen === 'scene') return view.scenes.some(scene => scene.id === params.id && !scene.locked);
  if (screen === 'person') return view.suspects.some(person => person.id === params.id);
  return true;
}

function here(): Place {
  const place = readPlace(currentAddress());
  return exists(place, useCaseStore.getState().view) ? place : MAP;
}

// ───────────────────────── entries ─────────────────────────

/**
 * The addresses from the map up to the open place: one for every step back. Every entry carries its own list, and that
 * counts more than the address of the entry. Next writes the address as well, once it has rendered a step, and by then
 * the browser can be back at another entry.
 */
function trail(): string[] | undefined {
  return (history.state as { trail?: string[] } | null)?.trail;
}

/** Where the player is, from the `#` on. */
export function currentAddress(): string {
  return trail()?.at(-1) ?? location.hash;
}

/** The trail a place should have that was opened by its address. */
function wayTo(place: Place): string[] {
  const { screen, layers } = place;
  const steps = Array.from({ length: layers.length + 1 }, (_, count): Place => ({ ...place, layers: layers.slice(0, count) }));
  return [...(screen === 'map' ? [] : [MAP]), ...steps].map(addressOf);
}

/** The trail of the open place, also when it was opened by its address and nobody has tapped yet. */
const wayHere = (): string[] => trail() ?? wayTo(here());

/** Puts it into the history: the current entry becomes the first step, the others go on top. */
function lay(steps: string[]): void {
  steps.forEach((_, i) => write(i ? 'pushState' : 'replaceState', steps.slice(0, i + 1)));
}

/** Not before the first tap, because Chrome's back button skips entries that appeared without one. */
function onTap(): void {
  if (trail()) return;
  lay(wayHere());
  guardScreen();
}

/** One write more than a hundred within ten seconds, and Safari breaks the page. Next adds two of its own to each of these. */
const MOST_WRITES = 25;
const WITHIN_MS = 10_000;
let writes: number[] = [];
const isCrowded = (): boolean => writes.length === MOST_WRITES && Date.now() - writes[0] < WITHIN_MS;

function write(how: 'pushState' | 'replaceState', steps: string[]): void {
  writes = [...writes, Date.now()].slice(-MOST_WRITES);
  history[how]({ trail: steps }, '', location.pathname + location.search + steps[steps.length - 1]);
  notify();
}

/** Going back takes the browser a moment. It tells when it has arrived, unless there was nothing to go back to. */
const ARRIVAL_MS = 1000;
let travelling: ReturnType<typeof setTimeout> | undefined;
let waiting: (() => void)[] = [];

function setOff(): void {
  travelling = setTimeout(arrive, ARRIVAL_MS);
}

function travel(steps: number): void {
  if (!steps) return;
  setOff();
  history.go(steps);
}

function arrive(): void {
  clearTimeout(travelling);
  travelling = undefined;
  notify();
  const next = waiting;
  waiting = [];
  next.forEach(whenArrived);
}

function whenArrived(step: () => void): void {
  if (travelling) waiting.push(step);
  else step();
}

// ───────────────────────── what comes before the screens ─────────────────────────

/** What a screen has the back key do while it says something, see `useBackKey`. */
let handler: (() => void) | undefined;

/** Until the returned function is called, the back key does `onBack` and moves nothing. */
export function holdBackKey(onBack: () => void): () => void {
  handler = onBack;
  guardScreen();
  return () => {
    if (handler !== onBack) return;
    handler = undefined;
    guardScreen();
  };
}

/** What the back key ends before it moves a screen: first what is played on top of it, then what is said on it. */
function interruption(): (() => void) | undefined {
  const { moment, done } = useMoment.getState();
  return moment ? done : handler;
}

/**
 * As long as there is something to end, one more entry with the same address lies on top of the others. The back key takes
 * that one, and the screen underneath stays.
 */
function guardScreen(): void {
  const steps = trail();
  if (travelling || !steps) return;
  const [below, top] = steps.slice(-2);
  const isGuarded = below === top, isBusy = interruption() !== undefined;
  // Nobody who gets on that fast is about to go back.
  if (isBusy && !isGuarded && !isCrowded()) write('pushState', [...steps, currentAddress()]);
  if (isGuarded && !isBusy) travel(-1);
}

function onPopState(): void {
  const interrupt = interruption();
  // Nobody here has asked for this step: it was the back key, or a swipe from the edge.
  if (interrupt && !travelling) {
    // Whatever follows from it waits until it is known where the player ends up.
    setOff();
    interrupt();
    // The entry is still there, one step ahead. Chrome's back button would skip a new one, for want of a tap.
    if (interruption()) return history.go(1);
  }
  arrive();
  guardScreen();
}

// ───────────────────────── moving ─────────────────────────

/** Back to a place on the way here. */
function returnTo(place: Place): void {
  const steps = trail();
  if (steps) travel(steps.indexOf(addressOf(place)) + 1 - steps.length);
  else lay(wayTo(place));
}

/** From a place on the way here to a new one, as another step or instead of it. */
function moveOn(from: Place, to: Place, how: 'pushState' | 'replaceState'): void {
  returnTo(from);
  whenArrived(() => {
    const steps = trail() ?? [];
    write(how, [...(how === 'pushState' ? steps : steps.slice(0, -1)), addressOf(to)]);
  });
}

/** Closes the layers and opens a screen. A screen the player came from is returned to, not opened a second time. */
export function go<S extends Screen>(screen: S, ...[params]: NoParams extends ScreenParams[S] ? [params?: ScreenParams[S]] : [params: ScreenParams[S]]): void {
  const target = { screen, params: params ?? {}, layers: [] } as Place;
  whenArrived(() => goTo(target));
}

function goTo(target: Place): void {
  if (wayHere().includes(addressOf(target))) return returnTo(target);
  const place = here();
  // From a list to one of its entries is a step. From entry to entry, or from tab to tab, is not.
  const sideways = place.screen === target.screen && Boolean(place.params.id || !target.params.id);
  moveOn({ ...place, layers: [] }, target, sideways ? 'replaceState' : 'pushState');
}

/** `id` is any text that tells the layers of the room apart. It may carry something: 'card:ev_01'. */
export function openLayer(id: string): void {
  whenArrived(() => {
    const place = here();
    if (!place.layers.includes(id)) moveOn(place, { ...place, layers: [...place.layers, id] }, 'pushState');
  });
}

/** Closes a layer and whatever lies on it. Does nothing when it is not open, so calling it twice or late is harmless. */
export function closeLayer(id: string): void {
  whenArrived(() => {
    const place = here();
    if (place.layers.includes(id)) returnTo({ ...place, layers: place.layers.slice(0, place.layers.indexOf(id)) });
  });
}

let lastBack = 0;

/** One step back inside the room. It does not lead out of it: on the map there is nowhere to go back to. */
export function back(): void {
  const now = Date.now();
  if (now - lastBack < DOUBLE_TAP_MS) return;
  lastBack = now;
  whenArrived(() => {
    const steps = wayHere();
    const below = steps[steps.indexOf(steps[steps.length - 1]) - 1];
    if (below !== undefined) returnTo(readPlace(below));
  });
}

// ───────────────────────── listening ─────────────────────────

const listeners = new Set<() => void>();
let stopListening = () => {};

function notify(): void {
  listeners.forEach(listener => listener());
}

/** The history is only touched while somebody listens: the other pages of the app have nothing to do with it. */
export function subscribe(listener: () => void): () => void {
  if (!listeners.size) stopListening = listen();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) stopListening();
  };
}

function listen(): () => void {
  window.addEventListener('popstate', onPopState);
  document.addEventListener('click', onTap, { capture: true });
  const stops = [
    useCaseStore.subscribe(({ view }, { view: before }) => {
      if (view && before && view.stage !== before.stage) go('map');
    }),
    useMoment.subscribe(({ moment }, { moment: before }) => {
      if (!moment !== !before) guardScreen();
    }),
  ];
  // The page may have been loaded again in the middle of something, which is over now.
  guardScreen();
  return () => {
    window.removeEventListener('popstate', onPopState);
    document.removeEventListener('click', onTap, { capture: true });
    stops.forEach(stop => stop());
    clearTimeout(travelling);
    travelling = undefined;
    waiting = [];
  };
}
