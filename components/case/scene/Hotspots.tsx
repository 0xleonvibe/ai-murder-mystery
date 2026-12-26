'use client';

import type { MouseEvent } from 'react';

import type { HotspotView, Id } from '@/types/case';

import { useView } from '../useView';
import type { Point } from './box';
import { Hotspot } from './Hotspot';
import { Names } from './Names';
import type { Side } from './placeNames';
import { numbersOf, stackingOf } from './spots';

interface HotspotsProps {
  spots: readonly HotspotView[];
  /** In percent of the picture. */
  marks: ReadonlyMap<Id, Point>;
  /** Where the names are written. */
  sides: ReadonlyMap<Id, Side>;
  glints: Readonly<Record<Id, number>>;
  lit: boolean;
  dark: boolean;
  /** There is no picture. The names stand in for the things. */
  blank: boolean;
  /** The answer from there is on its way. */
  searching?: Id;
  /** What was found there lies open, and its name would only be in the way. */
  open?: Id;
  onTap: (event: MouseEvent<HTMLElement>, spot: HotspotView) => void;
}

/** 可疑处: everything in the picture that can be searched, and what it is called once it has been. */
export function Hotspots({ spots, marks, sides, glints, lit, dark, blank, searching, open, onTap }: HotspotsProps) {
  const { evidence } = useView();
  const stacking = stackingOf(spots), numbers = numbersOf(spots, evidence);
  const named = spots.filter(({ id, done, gave }) => id !== open && (blank || (done && (!gave || dark))));
  return (
    <>
      <ul aria-label="可疑处" className="search-spots">
        {spots.map((spot, i) => (
          <Hotspot
            key={spot.id}
            spot={spot}
            mark={marks.get(spot.id)!}
            number={numbers.get(spot.id) ?? i + 1}
            glint={glints[spot.id]}
            lit={lit}
            searching={searching === spot.id}
            zIndex={stacking.get(spot.id)}
            onTap={event => onTap(event, spot)}
          />
        ))}
      </ul>
      <Names spots={named} marks={marks} sides={sides} />
    </>
  );
}
