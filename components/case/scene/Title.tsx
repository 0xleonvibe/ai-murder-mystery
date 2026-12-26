'use client';

import { useState } from 'react';

import { feedback, Slip, Stamp } from '@/components/kit';
import { numeral } from '@/lib/numerals';
import type { SceneView } from '@/types/case';

import './Title.css';

interface TitleProps {
  scene: SceneView;
  /** Something else has the player's attention: the seal waits. */
  busy: boolean;
  onPress: () => void;
}

/** The title slip in the corner. A tap tells once more what it looks like here. Once all is searched it is sealed. */
export function Title({ scene: { name, hotspots, exhausted }, busy, onPress }: TitleProps) {
  const [seal, setSeal] = useState({ there: exhausted, fresh: false });
  if (exhausted !== seal.there && !(exhausted && busy)) setSeal({ there: exhausted, fresh: exhausted });
  const seen = hotspots.filter(({ done }) => done).length;
  const sub = seen ? `看过${numeral(seen)}，共${numeral(hotspots.length)}` : '尚未细看';
  return (
    <h1 className="search-title">
      <button
        type="button"
        aria-label={`${name}，${sub}。再看一遍这里的样子`}
        onClick={() => {
          feedback('page');
          onPress();
        }}
      >
        <Slip vertical title={name} sub={sub} />
        {/* Over the corner, off the letters: a name may be so long that it needs all of the slip. */}
        {seal.there && <Stamp chit kind="seen" animate={seal.fresh} className="-right-9 -bottom-6 regular:-right-17 regular:-bottom-3.5" />}
      </button>
    </h1>
  );
}
