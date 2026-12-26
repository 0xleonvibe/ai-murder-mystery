'use client';

import type { CSSProperties } from 'react';

import { Dab, feedback, Slip, Sprite, useStage, type Layout } from '@/components/kit';
import { isLong, playedBy, useCast } from '@/lib/client/classic/cast';
import { useSections } from '@/lib/client/classic/nav';
import { useUnread } from '@/lib/client/classic/seen';

import { Picture } from '../shell/Picture';
import './talk.css';

/** 列队: everybody else in the dark, waiting to be taken aside. Whoever is touched steps into the light. */
export function LineUp() {
  const { layout } = useStage();
  const { openPerson } = useSections();
  const { people: fresh } = useUnread();
  const others = useCast().filter(person => !person.isYou);
  const columns = columnsFor(others.map(({ name }) => name), layout);
  return (
    <Picture>
      <h1 className="classic-line-up-title"><Slip title="私下找谁" /></h1>
      <div className="classic-line-up" style={{ '--columns': columns, '--rows': Math.ceil(others.length / columns) } as CSSProperties}>
        {others.map(person => (
          <button key={person.id} type="button" className="classic-line-up-place" onClick={() => { feedback('page'); openPerson(person.id); }}>
            <span className="classic-line-up-figure"><Sprite small lit crop="full" className="classic-line-up-sprite" sprites={person.portrait && { neutral: person.portrait }} dim={fresh.includes(person.id) ? 0.1 : 0.42} /></span>
            <span className="classic-line-up-name"><Slip title={person.name} sub={playedBy(person)} />{fresh.includes(person.id) && <Dab className="top-0 -right-px" />}</span>
          </button>
        ))}
      </div>
    </Picture>
  );
}

/** Many people close up, unless a name needs the width. */
function columnsFor(names: readonly string[], layout: Layout): number {
  const isCrowd = names.length > 4;
  const isWordy = names.some(isLong);
  if (layout === 'tall') return isCrowd && !isWordy ? 3 : 2;
  return isCrowd && isWordy ? Math.ceil(names.length / 2) : names.length;
}
