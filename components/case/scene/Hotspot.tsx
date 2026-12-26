'use client';

import type { CSSProperties, MouseEvent } from 'react';

import { Spot } from '@/components/kit';
import type { HotspotView } from '@/types/case';

import type { Point } from './box';
import './Hotspot.css';

const STATES = { hidden: '没看过', seen: '看过', taken: '已取证' };

interface HotspotProps {
  spot: HotspotView;
  /** Where its mark stands, in percent of the picture: where a finger finds it, whatever else is in front of it. */
  mark: Point;
  /** On the card, and no two rings are drawn alike. */
  number: number;
  glint?: number;
  lit: boolean;
  /** The answer is on its way. */
  searching: boolean;
  zIndex?: number;
  onTap: (event: MouseEvent<HTMLElement>) => void;
}

/** A suspicious place in the picture. The button covers the thing itself, but is never smaller than a fingertip. */
export function Hotspot({ spot: { rect, label, done, gave }, mark, number, glint, lit, searching, zIndex, onTap }: HotspotProps) {
  const state = gave ? 'taken' : done ? 'seen' : 'hidden';
  return (
    <li
      className="hotspot"
      data-searching={searching || undefined}
      style={{ '--x': rect.x, '--y': rect.y, '--w': rect.w, '--h': rect.h, '--mark-x': mark.x, '--mark-y': mark.y, zIndex } as CSSProperties}
    >
      <i aria-hidden className="hotspot-glow" />
      <button type="button" aria-label={`${label}，${STATES[state]}`} aria-busy={searching || undefined} onClick={onTap}>
        <Spot state={state} number={number} glint={glint} lit={(lit && !done) || searching} />
      </button>
    </li>
  );
}
