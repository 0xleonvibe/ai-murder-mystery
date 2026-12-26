'use client';

import type { MouseEvent, PointerEvent, RefObject } from 'react';

import type { SpeechHandle } from '@/components/kit';
import { usePress } from '@/lib/client/use-press';

/** A control stays what it is, and so does a layer on top: React lets its events come through to where it was opened. */
const isElsewhere = ({ currentTarget, target }: { currentTarget: Element; target: EventTarget }): boolean =>
  !currentTarget.contains(target as Element) || (target as Element).closest('button, input') !== null;

/**
 * While somebody speaks, the whole screen is as good as the words themselves: a tap goes on, holding runs ahead. For the
 * root of the screen.
 */
export function useListening(speechRef: RefObject<SpeechHandle | null>) {
  const { onPointerDown, onClick } = usePress({
    onTap: () => speechRef.current?.next(),
    onHoldStart: () => speechRef.current?.hurry(true),
    onHoldEnd: () => speechRef.current?.hurry(false),
  });
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) { if (!isElsewhere(event)) onPointerDown(event); },
    onClick(event: MouseEvent<HTMLElement>) { if (!isElsewhere(event)) onClick(event); },
  };
}
