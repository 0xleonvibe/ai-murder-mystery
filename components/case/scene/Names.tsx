import type { CSSProperties } from 'react';

import { Paper } from '@/components/kit';
import type { HotspotView, Id } from '@/types/case';

import type { Point } from './box';
import './Names.css';
import type { Side } from './placeNames';

interface NamesProps {
  spots: readonly HotspotView[];
  /** In percent of the picture. */
  marks: ReadonlyMap<Id, Point>;
  sides: ReadonlyMap<Id, Side>;
}

/** What the places are called, each next to its mark. One that nobody has seen yet stands in for the thing itself. */
export function Names({ spots, marks, sides }: NamesProps) {
  return (
    <div aria-hidden className="search-names">
      {spots.map(({ id, label, done }) => {
        const { x, y } = marks.get(id)!, side = sides.get(id);
        return (
          <Paper
            key={id}
            cut="chit"
            className="search-name"
            data-side={done ? side?.left ? 'left' : 'right' : 'middle'}
            data-above={(done && side?.above) || undefined}
            style={{ '--x': `${x}%`, '--y': `${y}%` } as CSSProperties}
          >
            {label}
          </Paper>
        );
      })}
    </div>
  );
}
