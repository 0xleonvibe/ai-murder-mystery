import { useMotionValue, type MotionValue } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

import { clamp } from '@/lib/math';

/** Under a finger the light would be hidden by the hand. */
const LIFT_PX = 26;
/** Holding the lamp near an edge moves the scene. */
const EDGE_PX = 64;
const EDGE_PX_PER_FRAME = 9;

interface HeldLamp {
  lit: boolean;
  /** Where the light falls, in px of the picture. */
  x: MotionValue<number>;
  y: MotionValue<number>;
  light: (on: boolean) => void;
  /** Every pointer event goes in here: the lamp has to know where the finger is before it is lit. */
  follow: (event: PointerEvent) => void;
}

/** A lamp in the hand, over a `picture` that is scrolled by `view`. */
export function useLamp(viewRef: RefObject<HTMLElement | null>, pictureRef: RefObject<HTMLElement | null>, onLight?: (lit: boolean) => void): HeldLamp {
  const x = useMotionValue(0), y = useMotionValue(0);
  const finger = useRef({ x: 0, y: 0 });
  const [lit, setLit] = useState(false);

  const aim = useCallback(() => {
    const box = pictureRef.current!.getBoundingClientRect();
    x.set(finger.current.x - box.left);
    y.set(finger.current.y - box.top);
  }, [pictureRef, x, y]);

  useEffect(() => {
    if (!lit) return;
    const scroller = viewRef.current!, box = scroller.getBoundingClientRect();
    const pull = (at: number, size: number) => EDGE_PX_PER_FRAME * (clamp((at - size) / EDGE_PX + 1, 0, 1) - clamp(1 - at / EDGE_PX, 0, 1));
    let frame = requestAnimationFrame(function creep() {
      scroller.scrollBy(pull(finger.current.x - box.left, box.width), pull(finger.current.y - box.top, box.height));
      aim();
      frame = requestAnimationFrame(creep);
    });
    return () => cancelAnimationFrame(frame);
  }, [viewRef, lit, aim]);

  const held = useRef(false);
  useEffect(() => { held.current = lit; }, [lit]);
  useEffect(() => {
    const scroller = viewRef.current!;
    // Otherwise the browser takes the moving finger for a swipe. It has to be listening before the finger comes down.
    const keepStill = (event: TouchEvent) => { if (held.current && event.cancelable) event.preventDefault(); };
    scroller.addEventListener('touchmove', keepStill, { passive: false });
    return () => scroller.removeEventListener('touchmove', keepStill);
  }, [viewRef]);

  return {
    lit,
    x,
    y,
    light(on) {
      if (on) aim();
      setLit(on);
      onLight?.(on);
    },
    follow({ clientX, clientY, pointerType }) {
      finger.current = { x: clientX, y: clientY - (pointerType === 'mouse' ? 0 : LIFT_PX) };
    },
  };
}
