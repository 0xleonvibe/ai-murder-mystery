'use client';

// What this player has not looked at yet: the dots on the navigation. The server does not know who has read what, so
// that is noted in this browser, room by room.

import { useEffect, useMemo } from 'react';
import { create } from 'zustand';

import type { PublicMessage } from '@/types/game';

import { readStored, writeStored } from '../storage.ts';
import { cluesOf } from './clues.ts';
import { TABLE, useLive, useRoom } from './store.ts';

/** How far something was read: the time of the last message, by conversation, and the number of clues. */
type Marks = Readonly<Record<string, number>>;

const CLUES = 'clues', VERDICT = 'verdict';

const useMarks = create<{ roomId: string; marks: Marks }>()(() => ({ roomId: '', marks: {} }));
const storageKey = (roomId: string) => `mm:read:${roomId}`;

/** Has to come before the first picture of a room: the end must not be shown to somebody who has not seen it played. */
export function recall(roomId: string): void {
  const stored = readStored(storageKey(roomId));
  useMarks.setState({ roomId, marks: stored && typeof stored === 'object' ? (stored as Marks) : {} });
}

function read(what: string, upTo: number): void {
  const { roomId, marks } = useMarks.getState();
  if ((marks[what] ?? 0) >= upTo) return;
  const next = { ...marks, [what]: upTo };
  useMarks.setState({ marks: next });
  writeStored(storageKey(roomId), next);
}

const lastTime = (messages: readonly PublicMessage[], you?: string): number =>
  messages.reduce((last, { timestamp, authorPublicId }) => (you && authorPublicId === you ? last : Math.max(last, timestamp)), 0);

interface Unread {
  table: boolean;
  /** The characters who have written something new. */
  people: readonly string[];
  clues: boolean;
  /** The end of the game has not been played yet. */
  verdict: boolean;
}

export function useUnread(): Unread {
  const view = useRoom();
  const live = useLive();
  const { marks } = useMarks();
  return useMemo(() => {
    const isNew = (what: string, upTo: number) => upTo > (marks[what] ?? 0);
    const you = view.you.publicId;
    return {
      table: isNew(TABLE, lastTime([...view.room.groupChatHistory, ...live], you)),
      people: Object.entries(view.room.yourPrivateChats).filter(([id, thread]) => isNew(id, lastTime(thread, you))).map(([id]) => id),
      clues: isNew(CLUES, cluesOf(view).length),
      verdict: view.reveal !== undefined && isNew(VERDICT, 1),
    };
  }, [view, live, marks]);
}

/** For the screen that shows them: whatever arrives while it is open has been read. */
export function useReadMessages(conversation: string, messages: readonly PublicMessage[]): void {
  const upTo = lastTime(messages);
  useEffect(() => read(conversation, upTo), [conversation, upTo]);
}

export function useReadClues(): void {
  const count = cluesOf(useRoom()).length;
  useEffect(() => read(CLUES, count), [count]);
}

/** For the performance itself: not to be played again. */
export const readVerdict = (): void => read(VERDICT, 1);
