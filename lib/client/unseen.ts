'use client';

// What this player has not looked at yet: the dots on the navigation bar and on the things themselves. The view knows
// what the room has found, but not who has seen it, so that is noted in this browser, room by room. Whatever a page
// shows counts as seen once the player leaves it; until then the new things on it stay marked.

import { useLayoutEffect, useMemo } from 'react';
import { create } from 'zustand';

import type { CaseView, DeductionView, Id } from '@/types/case';

import { useCase } from './case-store.ts';
import { IN_HAND, useNav, type Place, type Section } from './nav.ts';
import { readStored, writeStored } from './storage.ts';
import { selfOf } from './view.ts';

/** map: places, and that the way on is open. talk: people, file: evidence and statements, board: questions. */
export type Unseen = Record<Exclude<Section, 'help'>, readonly string[]>;

const NOTHING: Unseen = { map: [], talk: [], file: [], board: [] };

interface Seen {
  roomId: string;
  marks: ReadonlySet<string>;
}
export const useSeen = create<Seen>()(() => ({ roomId: '', marks: new Set() }));

/** The page, and the piece of evidence in the hand: what the player has in view, and has seen as soon as it is gone. */
let inView: ReadonlyMap<string, readonly string[]> = new Map();

const idOf = ({ id }: { id: Id }): Id => id;
const openScenes = (view: CaseView) => view.scenes.filter(scene => !scene.locked);
/** A question is news again when somebody has found the proof or the answer. */
const progress = ({ id, status }: DeductionView): string => `${id}:${status}`;
const wayOn = ({ stage, canAdvance }: CaseView): string[] => (canAdvance ? [`onward:${stage}`] : []);

export function unseenIn(view: CaseView, marks: ReadonlySet<string>): Unseen {
  const isNew = (item: { id: Id; done?: boolean }): boolean => !item.done && !marks.has(item.id);
  return {
    map: [...openScenes(view).filter(scene => isNew(scene) || scene.hotspots.some(isNew)).map(idOf), ...wayOn(view).filter(mark => !marks.has(mark))],
    talk: view.suspects.filter(person => isNew(person) || person.topics.some(isNew)).map(idOf),
    file: [...view.evidence, ...view.statements].filter(isNew).map(idOf),
    board: view.deductions.filter(item => !marks.has(progress(item))).map(idOf),
  };
}

function pageAt({ screen, params }: Place, view: CaseView): [name: string, marks: string[]] {
  switch (screen) {
    case 'map': return [screen, [...openScenes(view).map(idOf), ...wayOn(view)]];
    case 'scene': return [params.id, [params.id, ...view.scenes.find(({ id }) => id === params.id)?.hotspots.map(idOf) ?? []]];
    case 'talk': return [screen, view.suspects.map(idOf)];
    case 'person': return [params.id, [params.id, ...view.suspects.find(({ id }) => id === params.id)?.topics.map(idOf) ?? []]];
    // The file opens without a tab, chooses its page and then names it. Before that nothing of it is in view.
    case 'file': return [params.tab ?? screen, params.tab === 'evidence' || params.tab === 'statements' ? view[params.tab].map(idOf) : []];
    case 'board': return [screen, view.deductions.map(progress)];
    case 'help': return [screen, []];
  }
}

function inHandAt({ screen, params, layers }: Place): Id[] {
  const taken = layers.filter(layer => layer.startsWith(IN_HAND)).map(layer => layer.slice(IN_HAND.length));
  return screen === 'file' && params.id ? [...taken, params.id] : taken;
}

/** What somebody has said to this player is no news to them. The log tells who has been asking. */
function heard({ detectives, log, statements }: CaseView): Id[] {
  const self = selfOf(detectives)?.publicId;
  const gained = new Set(log.filter(({ byPublicId }) => byPublicId === self).flatMap(({ cardIds = [] }) => cardIds));
  return statements.map(idOf).filter(id => gained.has(id));
}

/** Has to know about every change of place and of the view. Repeating it does no harm. */
export function follow(place: Place, view: CaseView): void {
  // Before the investigation there is nothing to look at.
  if (!view.scenes.length) return;
  if (useSeen.getState().roomId !== view.roomId) startWith(view);
  const now = new Map<string, readonly string[]>([pageAt(place, view), ...inHandAt(place).map((id): [Id, Id[]] => [id, [id]])]);
  const gone = [...inView].filter(([name]) => !now.has(name));
  inView = now;
  remember([...gone.flatMap(([, marks]) => marks), ...heard(view)]);
}

function startWith(view: CaseView): void {
  const stored = readStored(storageKey(view.roomId));
  inView = new Map();
  // The places and people that are there from the beginning are no news.
  const marks = new Set<string>(Array.isArray(stored) ? stored : [...openScenes(view), ...view.suspects].map(idOf));
  useSeen.setState({ roomId: view.roomId, marks });
}

function remember(marks: string[]): void {
  const { roomId, marks: known } = useSeen.getState();
  if (marks.every(mark => known.has(mark))) return;
  const next = new Set([...known, ...marks]);
  useSeen.setState({ marks: next });
  writeStored(storageKey(roomId), [...next]);
}

const storageKey = (roomId: string): string => `mm:seen:${roomId}`;

/** Everything new, by section of the navigation bar: the ids of what it is on. */
export function useUnseen(): Unseen {
  const view = useCase();
  const nav = useNav();
  const seen = useSeen();
  useLayoutEffect(() => { if (view) follow(nav, view); }, [nav, view]);
  return useMemo(() => (view && view.scenes.length && seen.roomId === view.roomId ? unseenIn(view, seen.marks) : NOTHING), [view, seen]);
}
