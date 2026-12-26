'use client';

import { useEffect, useEffectEvent, useRef } from 'react';

import { useNav } from '@/lib/client/nav';

const FORM = 'petition';

/**
 * The form is a step in the history of the room, so that the back key gives it up instead of leaving the case.
 * `onBack` is left out by whoever may not do that.
 */
export function useWayBack(onBack: (() => void) | undefined): void {
  const { layers, openLayer } = useNav();
  const isOpen = onBack !== undefined, isHere = layers.includes(FORM);
  const wasHere = useRef(false);
  const goBack = useEffectEvent(() => onBack?.());

  useEffect(() => {
    if (!isOpen) return;
    if (!isHere) {
      if (wasHere.current) goBack();
      openLayer(FORM); // also after the back key: until the room has answered, the form is still there
    }
    wasHere.current = isHere;
  }, [isOpen, isHere, openLayer]);
}
