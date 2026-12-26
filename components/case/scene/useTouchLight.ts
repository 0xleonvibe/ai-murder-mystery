import { useRef, type PointerEvent, type RefObject } from 'react';

/**
 * The first answer to a touch, whatever it is going to be: a moment of lamplight under the finger.
 * @returns what goes on the light itself, and what goes on the element that is touched
 */
export function useTouchLight(): [RefObject<HTMLElement | null>, (event: PointerEvent) => void] {
  const light = useRef<HTMLElement>(null);
  return [light, ({ clientX, clientY }) => {
    const spark = light.current!, { left, top } = spark.offsetParent!.getBoundingClientRect();
    spark.style.translate = `${clientX - left}px ${clientY - top}px`;
    spark.animate([{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, offset: 0.25 }, { opacity: 0, scale: 1.15 }], 480);
  }];
}
