'use client';

import { Spot } from '@/components/kit';

import './Beyond.css';
import type { Edge, Beyond as Light } from './useBeyond';

const WAYS: Record<Edge, string> = { left: '左', right: '右', top: '上', bottom: '下' };

interface BeyondProps {
  light: Light;
  glint?: number;
  lit: boolean;
  /** Leads there. */
  onPress: () => void;
}

/**
 * Light falls in from the edge of the view: over there is something that nobody has looked at yet. A finger goes through
 * it, as it may want to drag the picture. Only a tap on it is for the light, which the scene finds out.
 */
export function Beyond({ light: { edge, x, y }, glint, lit, onPress }: BeyondProps) {
  const place = { className: 'search-beyond', 'data-edge': edge, style: { left: x, top: y } };
  const shine = (
    <>
      <i key={glint} aria-hidden className="search-beyond-glow" data-lit={lit || undefined} data-glint={glint !== undefined || undefined} />
      <svg aria-hidden viewBox="0 0 26 12" className="search-beyond-way"><path d="M0 0l13 5L26 0v5L13 12 0 5z" /></svg>
      <Spot state="hidden" number={1} glint={glint} lit={lit} />
    </>
  );
  if (!lit) return <span aria-hidden {...place}>{shine}</span>;
  return <button type="button" aria-label={`往${WAYS[edge]}看，那边还有没看过的`} onClick={onPress} {...place}>{shine}</button>;
}
