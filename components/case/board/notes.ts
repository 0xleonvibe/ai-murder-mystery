'use client';

import { useMemo } from 'react';
import { create } from 'zustand';

import { readStored, writeStored } from '@/lib/client/storage';
import type { DeductionView, Id } from '@/types/case';

import { useView } from '../useView';

export interface Attempt {
  cards: Id[];
  /** So many of them are of use. */
  hits: number;
}

/** What this player tried on one question. The room only remembers what came of it. */
interface Notes {
  /** The card in every slot. */
  placed: (Id | null)[];
  /** Combinations that do not hold. */
  tried: Attempt[];
}

type Notebook = Record<Id, Notes>;

/** By room. A question can be left to look something up, and the page can be reloaded: everything stays where it was. */
const useNotebooks = create<Record<string, Notebook>>()(() => ({}));

const storageKey = (roomId: string): string => `mm:board:${roomId}`;
const storedNotebook = (roomId: string): Notebook => (readStored(storageKey(roomId)) ?? {}) as Notebook;

export function useNotes({ id, slots }: DeductionView): [Notes, (change: Partial<Notes>) => void] {
  const { roomId } = useView();
  const stored = useMemo(() => storedNotebook(roomId), [roomId]);
  const blank: Notes = { placed: Array.from({ length: slots }, () => null), tried: [] };
  const notes = useNotebooks(rooms => rooms[roomId] ?? stored)[id] ?? blank;

  const note = (change: Partial<Notes>) => useNotebooks.setState(rooms => {
    const notebook = rooms[roomId] ?? storedNotebook(roomId);
    const next = { ...notebook, [id]: { ...(notebook[id] ?? blank), ...change } };
    writeStored(storageKey(roomId), next);
    return { [roomId]: next };
  });
  return [notes, note];
}

const isSame = (a: readonly Id[], b: readonly Id[]): boolean => a.length === b.length && a.every(id => b.includes(id));

/** What came of these cards the last time. */
export function attemptWith(tried: readonly Attempt[], cards: readonly Id[]): Attempt | undefined {
  return tried.find(attempt => isSame(attempt.cards, cards));
}

/** Cards that cannot lead anywhere from here: useless for this question, or tried with the ones that are in place. */
export function deadEnds(tried: readonly Attempt[], placed: readonly (Id | null)[]): Id[] {
  const inPlace = placed.filter(id => id !== null);
  const useless = tried.filter(({ hits }) => hits === 0).flatMap(({ cards }) => cards);
  const repeated = inPlace.length === placed.length - 1
    ? tried.filter(({ cards }) => inPlace.every(id => cards.includes(id))).flatMap(({ cards }) => cards.filter(id => !inPlace.includes(id)))
    : [];
  return [...new Set([...useless, ...repeated])];
}
