'use client';

import { useEffect, useEffectEvent, useRef } from 'react';

import { useNav } from '@/lib/client/nav';

/**
 * What a component shows is a layer of the room, open as long as it is there. `onClose` tells it that somebody has closed
 * that: the back key, the navigation, or the screen itself.
 */
export function useOwnLayer(id: string, onClose: () => void): void {
  const { layers, openLayer, closeLayer } = useNav();
  const isOpen = layers.includes(id), wasOpen = useRef(false);
  const leave = useEffectEvent(onClose);

  useEffect(() => {
    openLayer(id);
    return () => closeLayer(id);
  }, [id, openLayer, closeLayer]);
  useEffect(() => {
    if (wasOpen.current && !isOpen) leave();
    wasOpen.current = isOpen;
  }, [isOpen]);
}
