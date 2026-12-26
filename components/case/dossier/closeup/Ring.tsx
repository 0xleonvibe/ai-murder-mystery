'use client';

import { useLayoutEffect, useRef, type CSSProperties, type Ref } from 'react';

import { feedback, Paper } from '@/components/kit';
import { usePress } from '@/lib/client/use-press';

import type { Size } from './approach';
import { drawRing } from './drawRing';

interface RingProps {
  ref: Ref<HTMLButtonElement>;
  label: string;
  /** Looked at before. */
  done: boolean;
  open: boolean;
  /** Known as soon as the thing has its place. */
  size?: Size;
  /** Which way the label leans, to stay on the screen: -1 for a ring on the left. */
  lean: -1 | 0 | 1;
  onPress: () => void;
}

/** A detail, circled in pencil. Dragging that starts on it still turns the thing. */
export function Ring({ ref, label, done, open, size, lean, onPress }: RingProps) {
  const stroke = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ring = stroke.current!, sizes = new ResizeObserver(() => void drawRing(ring));
    sizes.observe(ring);
    return () => sizes.disconnect();
  }, []);
  const press = usePress({
    onTap: () => {
      feedback('examine');
      onPress();
    },
  });
  return (
    <button ref={ref} type="button" className="detail" style={size && { '--ring-w': `${size.width}px`, '--ring-h': `${size.height}px` } as CSSProperties} data-done={done || undefined} data-open={open || undefined} data-lean={lean} aria-expanded={open} aria-label={`细看${label}${done ? '，看过了' : ''}`} {...press}>
      <canvas ref={stroke} className="detail-ring" />
      <Paper cut="chit" className="detail-label">{label}</Paper>
    </button>
  );
}
