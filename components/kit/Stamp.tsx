'use client';

import { useEffect, type CSSProperties } from 'react';

import { cn } from '@/lib/utils';
import type { ScoreView } from '@/types/case';

import { feedback } from './feedback';
import { Paper } from './Paper';
import SHAPES from './stamps.json';
import { useTheme } from './theme';

export type StampKind = 'recorded' | 'untrue' | 'concluded' | 'closed' | 'cold' | 'seen' | 'sealed' | `rank-${ScoreView['rank']}`;

const WORDS: Record<StampKind, string> = {
  recorded: '记录在案', untrue: '不实', concluded: '定论', closed: '结案', cold: '悬案', seen: '已勘', sealed: '封',
  'rank-S': '评级 S', 'rank-A': '评级 A', 'rank-B': '评级 B', 'rank-C': '评级 C',
};

/** When the seal hits the paper. The same time is in Stamp.css. */
const LANDS_MS = 110;

interface StampProps {
  kind: StampKind;
  /** Comes down as it appears, with its sound. Leave it out for a stamp that was already there. */
  animate?: boolean;
  /** On a picture it could not be read, so there it brings a bit of paper. */
  chit?: boolean;
  /** In the lower right corner of the paper it was put on. */
  corner?: boolean;
  className?: string;
}

/**
 * A seal impression. Its shape comes from the theme of the case, its size from `--stamp` on itself or on anything above
 * it (as an area: a long stamp and a square one weigh the same), and the slight turn of a hand from its kind.
 */
export function Stamp({ kind, animate = false, chit, corner, className }: StampProps) {
  const theme = useTheme();

  useEffect(() => {
    if (!animate) return;
    const timer = setTimeout(() => feedback('stamp', 'heavy'), LANDS_MS);
    return () => clearTimeout(timer);
  }, [animate]);

  const shape = SHAPES[theme][kind];
  const impression = (
    <span
      role="img"
      aria-label={WORDS[kind]}
      className={cn('stamp', !chit && className)}
      data-kind={kind}
      data-corner={corner || undefined}
      data-animate={animate || undefined}
      style={{ '--side': Math.sqrt(shape).toFixed(3), aspectRatio: shape, backgroundImage: `url(/ui/${theme}/stamp-${kind}.webp)` } as CSSProperties}
    />
  );
  return chit ? <Paper cut="chit" data-animate={animate || undefined} className={cn('stamp-chit', className)}>{impression}</Paper> : impression;
}
