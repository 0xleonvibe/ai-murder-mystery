'use client';

import { useCallback, useEffect, useState, type RefObject } from 'react';

import { decoded } from './picture';

/** A picture that takes longer than this is announced by its placeholder. */
const PATIENCE_MS = 350;

interface Layer<T> {
  id: number;
  item: T;
}

/**
 * Pictures that replace each other. A new one lies on top and fades in; only when it reports with `cover` that it hides
 * the others are they taken away. So there is never a gap between two pictures, and no old one is kept in memory.
 */
export function useLayers<T>(top: T, keyOf: (item: T) => string): { layers: Layer<T>[]; cover: (id: number) => void } {
  const [layers, setLayers] = useState([{ id: 0, item: top }]);
  const newest = layers[layers.length - 1];
  if (keyOf(newest.item) !== keyOf(top)) setLayers([...layers, { id: newest.id + 1, item: top }]);
  const cover = useCallback((id: number) => setLayers(now => (now[0].id < id ? now.filter(layer => layer.id >= id) : now)), []);
  return { layers, cover };
}

/** `late`: show the placeholder, it takes a while. `prompt`: decoded before that. `ready`: decoded after it. */
type Arrival = 'waiting' | 'late' | 'prompt' | 'ready';

interface ArrivalOptions {
  /** See `useSecondTake`. */
  take?: number;
  patience?: number;
  /** Runs on the decoded picture before it is shown. */
  onDecoded?: (picture: HTMLImageElement) => void;
  /** It has not come. */
  onLost: () => void;
  /** It has faded in completely. */
  onCover: () => void;
}

/** Follows the picture in a layer until it is on screen. Shown only when decoded, or a large one would stop everything. */
export function useArrival(layer: RefObject<HTMLElement | null>, { take, ...options }: ArrivalOptions): Arrival {
  const [arrival, setArrival] = useState<Arrival>('waiting');
  // Taken as they are on mount: a layer shows one picture and is then replaced.
  const [{ patience = PATIENCE_MS, onDecoded, onLost, onCover }] = useState(options);

  useEffect(() => {
    const element = layer.current, picture = element?.querySelector('img');
    if (!element || !picture) return;
    // Decoded before the next frame, it would not fade in: there has to be a style to start from.
    void getComputedStyle(element).opacity;
    let gone = false;
    const timer = setTimeout(() => setArrival(now => (now === 'waiting' ? 'late' : now)), patience);
    decoded(picture).then(
      () => {
        if (gone) return;
        onDecoded?.(picture);
        setArrival(now => (now === 'waiting' ? 'prompt' : 'ready'));
      },
      () => { if (!gone) onLost(); },
    );
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [layer, take, patience, onDecoded, onLost]);

  const here = arrival === 'prompt' || arrival === 'ready';
  useEffect(() => {
    const stack = layer.current?.parentElement;
    if (!here || !stack) return;
    let gone = false;
    const fades = stack.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSTransition);
    Promise.all(fades.map(fade => fade.finished)).then(
      () => { if (!gone) onCover(); },
      () => undefined, // interrupted by an even newer picture, which will cover this one too
    );
    return () => { gone = true; };
  }, [layer, here, onCover]);

  return arrival;
}
