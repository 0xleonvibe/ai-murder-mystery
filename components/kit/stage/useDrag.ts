import { useRef, type PointerEvent, type RefObject, type WheelEvent } from 'react';

interface Drag {
  start: (event: PointerEvent) => void;
  move: (event: PointerEvent) => void;
  turn: (event: WheelEvent) => void;
}

/** Lets a mouse do what a finger does by itself: pull a scroller along. Its wheel goes sideways where there is no other way. */
export function useDrag(viewRef: RefObject<HTMLElement | null>): Drag {
  const from = useRef<{ x: number; y: number }>(undefined);
  return {
    start({ clientX: x, clientY: y, pointerType }) {
      from.current = pointerType === 'mouse' ? { x, y } : undefined;
    },
    move({ clientX: x, clientY: y, buttons }) {
      if (!from.current || buttons !== 1) return;
      viewRef.current!.scrollBy(from.current.x - x, from.current.y - y);
      from.current = { x, y };
    },
    turn({ deltaX, deltaY }) {
      if (!deltaX && !viewRef.current!.dataset.axis!.includes('y')) viewRef.current!.scrollBy(deltaY, 0);
    },
  };
}
