'use client';

import { Spot, useStage } from '@/components/kit';

import './Beyond.css';
import { bringToMiddle, type Viewport } from './room';
import type { Edge, Beyond as Light } from './useBeyond';

const WAYS: Record<Edge, string> = { left: '左', right: '右', top: '上', bottom: '下' };

interface BeyondProps {
  light: Light;
  glint?: number;
  /** It stays, and a tap on it leads there. */
  lit: boolean;
  viewport: Viewport;
}

/** Light falls in from the edge of the view: over there is something that nobody has looked at yet. */
export function Beyond({ light: { edge, mark, x, y }, glint, lit, viewport }: BeyondProps) {
  const { reducedMotion } = useStage();
  const place = { className: 'search-beyond', 'data-edge': edge, style: { left: x, top: y } };
  const shine = (
    <>
      <i key={glint} aria-hidden className="search-beyond-glow" data-lit={lit || undefined} data-glint={glint !== undefined || undefined} />
      <Spot state="hidden" number={1} glint={glint} lit={lit} />
    </>
  );
  if (!lit) return <span aria-hidden {...place}>{shine}</span>;
  return <button type="button" aria-label={`往${WAYS[edge]}看，那边还有没看过的`} onClick={() => bringToMiddle(mark, viewport, reducedMotion ? 'instant' : 'smooth')} {...place}>{shine}</button>;
}
