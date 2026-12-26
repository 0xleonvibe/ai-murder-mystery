'use client';

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';

import { DOUBLE_TAP_MS } from '@/lib/client/double-tap';
import { useNav } from '@/lib/client/nav';
import type { CardView, CaseView, Id, SuspectView } from '@/types/case';

import { cardsOf, wordsOf } from './lines';

const PANELS = ['topics', 'show', 'break', 'ask'] as const;
export type Panel = (typeof PANELS)[number];

export interface PanelState {
  /** The stub that is folded down, even while its panel is out of sight. */
  open?: Panel;
  /** What the page shows instead of the transcript. The line for one's own questions leaves the transcript where it is. */
  shown?: Exclude<Panel, 'ask'>;
  /** 拆穿: the sentence that was picked. */
  claim?: CardView;
  /** A card is wanted, so the tray is out. */
  holding: boolean;
  /** What was drawn from it. */
  card?: CardView;
  toggle: (panel: Panel) => void;
  close: (panel: Panel) => void;
  pickClaim: (id: Id | undefined) => void;
  drawCard: (id: Id | undefined) => void;
}

/**
 * Which of the four stubs is folded down, and what the player holds in their hands. Every panel is an entry of the
 * browser's history, so that the back key puts them away one by one. Escape does the same.
 */
export function usePanel(screenRef: RefObject<HTMLElement | null>, view: CaseView, person: SuspectView, speaking: boolean): PanelState {
  const { layers, openLayer, closeLayer } = useNav();
  const [hands, setHands] = useState<{ claim?: Id; card?: Id }>({});
  const opened = useRef({ id: '', at: 0 });

  const stack = PANELS.filter(id => layers.includes(id)).sort((a, b) => layers.indexOf(a) - layers.indexOf(b));
  const open = stack.at(-1);
  // Whoever speaks has the page to themselves, and what was open on it comes back afterwards. And while a remark of the
  // assistant lies over a first meeting, there is nothing to choose from yet.
  const shown = speaking || open === 'ask' || !person.met ? undefined : open;
  const claim = shown === 'break' ? wordsOf(view, person.id).find(({ id, broken }) => id === hands.claim && !broken) : undefined;
  const holding = shown === 'show' || claim !== undefined;
  const card = holding ? cardsOf(view).find(({ id }) => id === hands.card && id !== claim?.id) : undefined;

  function fold(id: Panel): void {
    opened.current = { id, at: performance.now() };
    openLayer(id);
  }

  // Somebody with something new to talk about is asked at once. Not when the page has only been loaded: Chrome's back
  // button skips whatever has come into its history without a tap.
  const begin = useEffectEvent(() => {
    const hasNew = person.met && person.topics.some(({ isNew }) => isNew);
    if (hasNew && !layers.length && navigator.userActivation?.hasBeenActive !== false) fold('topics');
  });
  useEffect(() => begin(), []);

  const onKeyDown = useEffectEvent(({ key }: KeyboardEvent) => {
    if (key === 'Escape' && open && !speaking && !screenRef.current?.closest('[inert]')) closeLayer(open);
  });
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return {
    open,
    shown,
    claim,
    holding,
    card,
    toggle(id) {
      // Every time with empty hands.
      setHands({});
      if (!stack.includes(id)) return fold(id);
      const { id: latest, at } = opened.current;
      if (latest === id && performance.now() - at < DOUBLE_TAP_MS) return; // the second half of a double tap
      closeLayer(id === open ? id : stack[stack.indexOf(id) + 1]);
    },
    close: closeLayer,
    pickClaim: id => setHands(now => ({ ...now, claim: id })),
    drawCard: id => setHands(now => ({ ...now, card: id })),
  };
}
