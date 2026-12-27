'use client';

import { useState } from 'react';

import { feedback } from '@/components/kit';
import { act } from '@/lib/client/case-store';
import { present } from '@/lib/client/moments';
import { wait } from '@/lib/math';
import type { CardView, DeductionView, Id } from '@/types/case';

import { attemptWith, useNotes } from './notes';

/** The cords are pulled for a moment before they hold or give way. */
const PULL_MS = 420;
/** The seal comes down before anything is said about it. */
const SEAL_MS = 1100;

/** What the player does next. */
type Phase = 'collect' | 'connect' | 'explain' | 'solved';

/** Filling the slots, tying everything together, settling on an explanation: the state of one question and its moves. */
export function useWork(question: DeductionView, cards: readonly CardView[]) {
  const [notes, note] = useNotes(question);
  const [pulling, setPulling] = useState(false);
  /** Tied together just now and not before: a jerk goes through the cards. */
  const [isTied, setTied] = useState(false);
  /** The explanations, while one of them is being weighed. A solved question no longer has them. */
  const [weighed, setWeighed] = useState<DeductionView['options']>();
  /** Solved just now and not before: the seal comes down in front of the player. */
  const [isSealed, setSealed] = useState(false);

  const { id: deductionId, status, slots, proof } = question;
  const collecting = status === 'open' || pulling;
  // There are empty places only while cards are picked. If the case was rewritten later on, the proof may be lost.
  const chosen = collecting ? notes.placed : proof ?? [];
  const placed = Array.from({ length: collecting ? slots : chosen.length }, (_, slot) => cards.find(({ id }) => id === chosen[slot])?.id ?? null);
  const inPlace = placed.filter(id => id !== null);
  const attempt = inPlace.length === slots ? attemptWith(notes.tried, inPlace) : undefined;
  const options = weighed ?? question.options;

  const phase: Phase = collecting
    ? inPlace.length === slots && !attempt ? 'connect' : 'collect'
    : options && (weighed || status === 'linked') ? 'explain' : 'solved';

  return {
    phase, placed, inPlace, attempt, pulling, isTied, options, isSealing: isSealed || weighed !== undefined, tried: notes.tried,

    /** Into this slot, or the first empty one. Whatever was there goes back. */
    put(id: Id, slot = placed.indexOf(null)): void {
      if (slot >= 0) note({ placed: placed.map((other, i) => (i === slot ? id : other === id ? null : other)) });
    },
    takeBack(id: Id): void {
      note({ placed: placed.map(other => (other === id ? null : other)) });
    },
    async connect(): Promise<void> {
      if (pulling) return;
      setPulling(true);
      const [outcome] = await Promise.all([act({ type: 'link', deductionId, cardIds: inPlace }), wait(PULL_MS)]);
      if (outcome?.effect === 'linked') {
        setTied(true);
        feedback('link', 'success');
      } else if (outcome?.result === 'miss') {
        note({ tried: [...notes.tried, { cards: inPlace, hits: outcome.hits ?? 0 }] });
        feedback('miss', 'warning');
      }
      setPulling(false);
      await present(outcome, { skipLines: true }); // how many are of use is written under the question
    },
    async explain(optionId: string): Promise<void> {
      if (weighed) return;
      setWeighed(options);
      const outcome = await act({ type: 'conclude', deductionId, optionId });
      if (outcome?.effect === 'solved') {
        setSealed(true);
        await wait(SEAL_MS);
        await present(outcome);
      } else {
        if (outcome?.lines.length) feedback('miss', 'warning');
        void present(outcome, { skipLines: true }); // the reason is written on the explanation
      }
      setWeighed(undefined);
    },
  };
}

export type Work = ReturnType<typeof useWork>;
