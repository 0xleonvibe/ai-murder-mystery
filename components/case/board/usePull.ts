'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

import { feedback, useStage } from '@/components/kit';
import type { CardView, Id } from '@/types/case';

/** As far as a finger may move in a press. */
const SLOP_PX = 10;
/** A finger that goes flatter than this scrolls the tray: rise over run, 20 degrees. */
const PULL_SLOPE = 0.36;
const HOME = { duration: 240, easing: 'cubic-bezier(.16, .84, .28, 1)' };

/** A card on the page, and what it shows. */
export interface Grasped {
  card: CardView;
  face: HTMLElement;
}

interface PullOptions {
  /** The tray stands at the side and scrolls up and down, so a card is pulled out of it sideways. */
  sideways: boolean;
  /** Missing while nothing can be put down. */
  onDrop?: (id: Id, from: DOMRect, slot: number) => void;
}

interface Dragged {
  card: CardView;
  /** Where it was when it was picked up, and how far it had come by then. */
  start: DOMRect;
  offset: { x: number; y: number };
  /** How wide its row is: what the card was laid out by. */
  room: number;
}

/** A card that is pulled out of the tray follows the finger and goes to the nearest slot. */
export function usePull(desk: RefObject<HTMLElement | null>, { sideways, onDrop }: PullOptions) {
  const { reducedMotion } = useStage();
  const [dragged, setDragged] = useState<Dragged>();
  const [over, setOver] = useState<number>();
  const isPulled = useRef(false);
  const ghost = useRef<HTMLDivElement>(null);
  const letGo = useRef<() => void>(undefined);
  useEffect(() => () => letGo.current?.(), []);

  /** The slot closest to the finger, once that has left the tray. */
  const slotAt = (x: number, y: number): number | undefined => {
    const tray = desk.current?.querySelector('.tray')?.getBoundingClientRect();
    if (!tray || (x > tray.left && y > tray.top)) return undefined;
    const distances = [...(desk.current?.querySelectorAll('.slot') ?? [])].map(slot => {
      const { left, top, width, height } = slot.getBoundingClientRect();
      return Math.hypot(left + width / 2 - x, top + height / 2 - y);
    });
    return distances.indexOf(Math.min(...distances));
  };

  const follow = (down: PointerEvent, { card, face }: Grasped, isReading: () => boolean) => {
    if (!onDrop || !face.closest('.tray')) return;
    letGo.current?.();
    const tracking = new AbortController();
    const start = face.getBoundingClientRect(), row = face.parentElement!;
    const canScroll = down.pointerType !== 'mouse' && hasMore(row, sideways);
    const isScroll = (rise: number, run: number) => canScroll && rise < Math.abs(run) * PULL_SLOPE;
    const stop = () => {
      tracking.abort();
      isPulled.current = false;
      face.removeAttribute('data-pulled');
      setDragged(undefined);
      setOver(undefined);
    };
    const on = (type: 'pointermove' | 'pointerup' | 'pointercancel', listener: (event: PointerEvent) => void) =>
      window.addEventListener(type, event => { if (event.pointerId === down.pointerId) listener(event); }, { capture: true, signal: tracking.signal });

    on('pointermove', event => {
      const x = event.clientX - down.clientX, y = event.clientY - down.clientY;
      if (!isPulled.current) {
        if (Math.hypot(x, y) <= SLOP_PX) return;
        if (isReading() || (sideways ? isScroll(-x, y) : isScroll(-y, x))) return stop();
        isPulled.current = true;
        face.setAttribute('data-pulled', '');
        setDragged({ card, start, offset: { x, y }, room: roomIn(row) });
        feedback('page');
      }
      if (ghost.current) ghost.current.style.transform = `translate(${x}px, ${y}px)`;
      setOver(slotAt(event.clientX, event.clientY));
    });
    on('pointerup', async event => {
      const slot = isPulled.current ? slotAt(event.clientX, event.clientY) : undefined;
      if (slot !== undefined) onDrop(card.id, ghost.current?.firstElementChild?.getBoundingClientRect() ?? start, slot);
      else if (isPulled.current && !reducedMotion) {
        tracking.abort();
        await ghost.current?.animate([{}, { transform: 'none' }], HOME).finished.catch(() => undefined);
        if (letGo.current !== stop) return;
      }
      stop();
    });
    on('pointercancel', stop);
    letGo.current = stop;
  };

  return { dragged, ghost, over, isPulled, follow };
}

/** Whether there are more cards than the tray shows. The kit marks this on the tray, but only for one that scrolls sideways. */
function hasMore(cards: Element, isUpright: boolean) {
  return (isUpright ? cards.scrollHeight - cards.clientHeight : cards.scrollWidth - cards.clientWidth) > 4;
}

function roomIn(row: Element) {
  const { paddingLeft, paddingRight } = getComputedStyle(row);
  return row.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
}
