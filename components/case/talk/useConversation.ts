'use client';

import { useEffect, useEffectEvent, useState } from 'react';

import { act, askFreely, useCaseStore, useConnection } from '@/lib/client/case-store';
import { present, useOwnLines, usePlaying, type Outcome } from '@/lib/client/moments';
import { randomId } from '@/lib/client/random-id';
import type { CardView, CaseView, Emotion, Id } from '@/types/case';

import { asideIn, exchangeOf, faceAt, linesOf, restOf, shockOf, type Exchange, type Line } from './lines';

/** What is written on the page: the past in small print, below it what is being said, or was said last. */
export interface Page {
  past: Line[];
  exchange?: Exchange;
  /** Which of its lines is being said. */
  at: number;
  speaking: boolean;
  /** Follows as soon as this one has been heard. */
  next?: Page;
}

type Turned = Page & { exchange: Exchange };

const atRest = (view: CaseView, person: Id): Page => ({ past: linesOf(view, person), at: 0, speaking: false });

/** The page with a new question on it, before there is an answer. */
const turned = (view: CaseView, person: Id, asked: Line[] = []): Turned => ({
  past: linesOf(view, person),
  exchange: { id: randomId(), asked, lines: [], arriving: true, shock: shockOf(view, person) },
  at: 0,
  speaking: true,
});

export interface Conversation {
  page: Page;
  face: Emotion;
  ask: (topicId: Id) => Promise<void>;
  /** The player's own words. false: they did not get through and should stay in the field. */
  askFreely: (text: string) => Promise<boolean>;
  show: (card: CardView) => Promise<void>;
  /** For what is acted out before it is written down: take a page first, and `hear` the outcome on it. */
  turn: () => Turned;
  hear: (outcome: Outcome, on: Turned) => void;
  onLine: (at: number) => void;
  /** The last line has been read. */
  finish: () => void;
  /** Puts what the others have asked on the page. Only when the player is looking elsewhere. */
  catchUp: () => void;
}

/**
 * Questions and answers with one person. The page only grows by what happens here: what the others ask at the same time
 * is not put on it before the player's own next question, so nothing moves while it is being read.
 */
export function useConversation(person: Id, view: CaseView): Conversation {
  const playing = usePlaying();
  const connected = useConnection() === 'ready';
  const [, tell] = useOwnLines();
  const { met, mood, topics } = view.suspects.find(({ id }) => id === person)!;
  const [greeting, setGreeting] = useState(!met);
  const [page, setPage] = useState<Page>(() => (met ? atRest(view, person) : turned(view, person)));

  function hear(outcome: Outcome, { past, exchange: { asked, shock } }: Turned): void {
    if (!outcome.lines.length) {
      // Somebody else was faster. By now the view has what was said.
      void present(outcome);
      return setPage(atRest(useCaseStore.getState().view ?? view, person));
    }
    const exchange = { ...exchangeOf(outcome, person, asked), shock };
    tell(restOf(outcome, exchange));
    setPage({ past, exchange, at: 0, speaking: true });
  }

  /** Nobody waits for the server in front of a dead page: the question is written down at once. */
  function open(id: string, text: string): Turned {
    const next = turned(view, person, [{ id, speaker: 'detective', text }]);
    setPage(next);
    return next;
  }

  async function ask(topicId: Id): Promise<void> {
    const opened = open(topicId, topics.find(({ id }) => id === topicId)!.question);
    const outcome = await act({ type: 'ask', topicId });
    if (outcome) hear(outcome, opened);
    else setPage(page);
  }

  async function show(card: CardView): Promise<void> {
    const opened = open(card.id, `（出示「${card.title}」）`);
    const outcome = await act({ type: 'show', characterId: person, cardId: card.id });
    if (!outcome) setPage(page);
    else if (outcome.result === 'miss') {
      void present(outcome);
      await improvise({ text: '', cardId: card.id }, opened);
    } else hear(outcome, opened);
  }

  /** An answer that nobody wrote beforehand. It comes in piece by piece. */
  async function improvise(question: { text: string; cardId?: Id }, opened: Turned): Promise<boolean> {
    let answer: Line = { id: opened.exchange.id, speaker: person, text: '', improvised: true };
    const write = (change: Partial<Exchange>) => setPage(now => (
      now.exchange?.id === opened.exchange.id ? { ...now, exchange: { ...now.exchange, ...change } } : now
    ));
    const answered = await askFreely({ characterId: person, ...question }, event => {
      if (event.type === 'emotion') answer = { ...answer, emotion: event.emotion };
      if (event.type === 'delta') answer = { ...answer, text: answer.text + event.text };
      if (event.type === 'done') answer = { ...answer, text: event.entry.text, emotion: event.entry.emotion };
      if (event.type !== 'authored') return write({ lines: [answer], aside: event.type === 'done' ? asideIn(event.view, person) : undefined });

      // The case has its own answer: instead of an improvised one, or right after it. What was asked stays above it.
      const { outcome } = event.response;
      const exchange = { ...exchangeOf(outcome, person), shock: opened.exchange.shock };
      tell(restOf(outcome, exchange));
      const past = [...opened.past, ...opened.exchange.asked];
      if (answer.text) setPage(now => ({ ...now, next: { past: [...past, answer], exchange, at: 0, speaking: true } }));
      else setPage({ past, exchange, at: 0, speaking: true });
    });
    if (answered) write({ arriving: false });
    else setPage(page);
    return answered;
  }

  const greeted = useEffectEvent((outcome: Outcome) => {
    setGreeting(false);
    hear(outcome, page as Turned);
  });
  useEffect(() => {
    if (!greeting || playing || !connected) return;
    void act({ type: 'meet', characterId: person }).then(outcome => { if (outcome) greeted(outcome); });
  }, [greeting, playing, connected, person]);

  return {
    page,
    face: faceAt(page.exchange ?? { id: '', asked: [], lines: [], shock: shockOf(view, person) }, page.at, person) ?? mood,
    ask,
    askFreely: text => improvise({ text }, open('own', text)),
    show,
    turn: () => turned(view, person),
    hear,
    onLine: at => setPage(now => ({ ...now, at })),
    finish() {
      if (!page.next) tell(null);
      setPage(({ next, ...now }) => next ?? { ...now, speaking: false });
    },
    catchUp: () => setPage(now => (now.speaking ? now : atRest(view, person))),
  };
}
