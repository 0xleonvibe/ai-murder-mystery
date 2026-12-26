'use client';

import { useState } from 'react';

import { feedback } from '@/components/kit';
import { act, useCaseStore } from '@/lib/client/case-store';
import { useOwnLines, usePlaying } from '@/lib/client/moments';
import { selfOf } from '@/lib/client/view';
import { wait } from '@/lib/math';
import type { CardView, Id } from '@/types/case';

import { useView } from '../useView';
import { catchUp, clear, settle, type Duel } from './duel';

/** From the draw until everybody sees what came of it: the flight, and a breath. */
const SUSPENSE_MS = 820;

/** Rooms in which this player has torn the last excuse, and has heard on the spot what came after it. */
const confessed = new Set<string>();
export const hasHeardConfession = (roomId: string): boolean => confessed.has(roomId);

/**
 * 对决, one round after the other: the rebuttal is laid on the report strip by strip, a card is thrown back at it, and
 * either the strips tear or the lamp goes down.
 */
export function useDuel() {
  const { roomId, detectives, showdown } = useView();
  const playing = usePlaying();
  const [reply, setReply] = useOwnLines();
  const [heard, setHeard] = useState<Id | null>(null);
  const [tried, setTried] = useState<readonly string[]>([]);
  const [duel, setDuel] = useState<Duel>(() => ({
    round: null, misses: showdown?.misses ?? 0, news: null, thrown: null, ripping: false, torn: null,
    // The opening is only read out to the host, who has asked for all this.
    known: playing && !selfOf(detectives)?.isHost ? 0 : (showdown?.said.length ?? 0),
  }));
  const { round, misses, news, thrown, ripping, torn } = duel;

  const next = playing || !showdown ? duel : catchUp(duel, showdown);
  if (next !== duel) setDuel(next);

  const attempt = (cardId: Id) => `${round?.roundId}/${cardId}`;

  const strike = async (card: CardView, from: DOMRect, to: DOMRect) => {
    if (!round || thrown || ripping) return;
    setDuel(now => ({ ...now, thrown: { card, from, to, fate: 'flying' } }));
    const [outcome] = await Promise.all([act({ type: 'refute', roundId: round.roundId, cardId: card.id }), wait(SUSPENSE_MS)]);
    const newest = useCaseStore.getState().view?.showdown ?? round;
    setReply(outcome);
    setDuel(now => settle(now, outcome, newest));
    if (outcome?.result === 'miss') feedback('miss', 'warning');
    if (outcome?.result === 'ok' && round.round === round.totalRounds) confessed.add(roomId);
    if (outcome && outcome.result !== 'ok') setTried(now => [...now, attempt(card.id)]);
  };

  const isTorn = round !== null && torn === round.roundId;
  return {
    round,
    /** Chances left. */
    left: Math.max(0, (round?.lives ?? showdown?.lives ?? 3) - misses),
    /** The rebuttal has been read to the end. */
    heard: round !== null && heard === round.roundId,
    onHeard: () => setHeard(round?.roundId ?? null),
    isTorn,
    ripping,
    onRipped: () => setDuel(clear),
    /** The last excuse is gone. */
    isOver: isTorn && round.round === round.totalRounds,
    thrown,
    // The end of the flight may be reported after the answer has already sent the card on its way.
    onLanded: () => setDuel(now => (now.thrown?.fate === 'flying' ? { ...now, thrown: { ...now.thrown, fate: 'lying' } } : now)),
    onGone: () => setDuel(now => ({ ...now, thrown: null })),
    strike,
    isTried: (cardId: Id) => tried.includes(attempt(cardId)),
    /** What is said about the card, once it has had its effect. */
    reply: ripping || thrown ? null : (reply ?? news),
    missed: reply?.result === 'miss',
    onAnswered: () => {
      setReply(null);
      setDuel(now => ({ ...now, news: null }));
    },
  };
}
