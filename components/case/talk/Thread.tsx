'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

import { Cord, Pin } from '@/components/kit';
import { clamp } from '@/lib/math';
import type { Id } from '@/types/case';

import { cardIn } from './Hand';
import './Thread.css';

interface ThreadProps {
  /** On the sentence. */
  pin: RefObject<HTMLElement | null>;
  tray: RefObject<HTMLElement | null>;
  /** The drawn one. Render the thread before there is any: the cord has to load its picture. */
  card?: Id;
  taut: boolean;
}

/** From the upper edge of a card to its tack. */
const TACK_PX = 13;

/**
 * The cord between a sentence and the card that is held against it. The tray scrolls, sorts and lifts its cards by
 * itself, so the drawn card is looked up on every frame. While it is out of sight, the cord ends at the edge of the tray.
 */
export function Thread({ pin, tray, card, taut }: ThreadProps) {
  const whole = useRef<HTMLDivElement>(null), tack = useRef<HTMLElement>(null);
  const tied = card !== undefined;
  useLayoutEffect(() => {
    let frame = 0;
    const follow = () => {
      const drawn = card && cardIn(tray.current, card)?.getBoundingClientRect();
      const bounds = tray.current?.getBoundingClientRect(), stage = tack.current?.offsetParent?.getBoundingClientRect();
      // The tray may be showing another kind of cards.
      whole.current!.style.visibility = drawn ? '' : 'hidden';
      if (drawn && bounds && stage) {
        const x = clamp(drawn.left + drawn.width / 2, bounds.left + TACK_PX, bounds.right - TACK_PX);
        tack.current!.style.transform = `translate(${x - stage.left}px, ${drawn.top + TACK_PX - stage.top}px)`;
      }
      frame = requestAnimationFrame(follow);
    };
    if (card) follow();
    return () => cancelAnimationFrame(frame);
  }, [tray, card]);
  return (
    <div ref={whole} className="contents">
      {tied && <Pin ref={tack} className="talk-tack" />}
      {/* A new one every time: it does not wipe out what it has drawn when it loses one end. */}
      <Cord key={String(tied)} from={pin} to={tack} taut={taut} />
    </div>
  );
}
