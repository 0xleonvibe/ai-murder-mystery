'use client';

import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from 'react';

import { usePress } from '@/lib/client/use-press';
import type { CardView, Id } from '@/types/case';

import { usePull, type Grasped } from './usePull';
import { useReading } from './useReading';

interface GripOptions {
  cards: readonly CardView[];
  sideways: boolean;
  onDrop?: (id: Id, from: DOMRect, slot: number) => void;
}

/**
 * What the tray cannot do itself: a card under a resting finger can be read, and one that is pulled out goes to a slot.
 * `grip` belongs on an element around the tray and the slots.
 */
export function useGrip(desk: RefObject<HTMLElement | null>, { cards, ...pulling }: GripOptions) {
  const reading = useReading(desk);
  const { follow, isPulled, dragged, ghost, over } = usePull(desk, pulling);
  const { isOpen } = reading;
  const pressed = useRef<Grasped & { y: number }>(undefined);
  const press = usePress({ onHoldStart: () => reading.show(pressed.current?.card), onHoldEnd: () => reading.show(undefined) });

  // Otherwise the tray takes the finger for its own scrolling, which ends the press.
  useEffect(() => {
    const element = desk.current;
    const keep = (event: TouchEvent) => { if ((isOpen.current || isPulled.current) && event.cancelable) event.preventDefault(); };
    element?.addEventListener('touchmove', keep, { passive: false });
    return () => element?.removeEventListener('touchmove', keep);
  }, [desk, isOpen, isPulled]);

  return {
    dragged, ghost, over,
    held: reading.card,
    /** Where the card is that has just been tapped. */
    tappedAt: () => pressed.current?.face.getBoundingClientRect(),
    grip: {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        const found = cardAt(event.target, cards);
        pressed.current = found && { ...found, y: event.clientY };
        if (!found || !event.isPrimary || event.button !== 0) return;
        press.onPointerDown(event);
        follow(event.nativeEvent, found, () => isOpen.current);
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        if (event.isPrimary && isOpen.current && pressed.current) reading.push(pressed.current.y, event.clientY);
      },
      // Without a pointer: the keyboard and screen readers.
      onClickCapture(event: MouseEvent<HTMLElement>) {
        const found = cardAt(event.target, cards);
        if (found) pressed.current = { ...found, y: event.clientY };
      },
      // Held down, the space bar does what a finger does. A button would click when it is let go.
      onKeyDownCapture(event: KeyboardEvent<HTMLElement>) {
        if (isOpen.current && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
          event.preventDefault();
          reading.step(event.key === 'ArrowDown' ? 1 : -1);
        }
        if (!event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return;
        event.preventDefault();
        if (event.key === ' ' && !isOpen.current) reading.show(cardAt(event.target, cards)?.card);
      },
      onKeyUpCapture(event: KeyboardEvent<HTMLElement>) {
        if (event.key !== ' ' || !isOpen.current) return;
        event.preventDefault();
        reading.show(undefined);
      },
    },
  };
}

/** In the tray or in a slot. */
function cardAt(target: EventTarget, cards: readonly CardView[]): Grasped | undefined {
  const face = target instanceof Element ? target.closest<HTMLElement>('.card') : null;
  const card = cards.find(({ id }) => id === face?.dataset.card);
  return face && card ? { card, face } : undefined;
}
