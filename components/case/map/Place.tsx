'use client';

import { useRef, type CSSProperties, type MouseEvent } from 'react';

import { Dab, feedback, Photo, Pin, Portrait, Slip, Stamp, useStage } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import { preload, release } from '@/lib/client/preload';
import { countOf } from '@/lib/numerals';
import type { CaseAssets, ImageAsset, SceneView, SuspectView } from '@/types/case';

import './Place.css';

/** No photograph hangs straight, and no two of them alike: degrees, and how much of the room it has to the right and down. */
const HANGS = [[-2.1, -.8, .5], [1.5, .7, -.9], [-.9, .4, 1], [1.9, -1, -.4], [-1.6, .9, .7], [1.1, -.5, -1], [-2.3, 1, .2]] as const;

interface PlaceProps {
  scene: SceneView;
  order: number;
  asset?: ImageAsset;
  /** Who can be met there. */
  people: SuspectView[];
  sprites?: CaseAssets['sprites'];
  /** There is something the player has not seen yet. */
  fresh: boolean;
}

/** One place on the map: a pinned photograph with its name below. What is still locked is tied up and sealed. */
export function Place({ scene, order, asset, people, sprites, fresh }: PlaceProps) {
  const { id, name, locked, lockedHint = '现在还进不去。', visited, exhausted, hotspots } = scene;
  const { reducedMotion } = useStage();
  const { go } = useNav();
  const hint = useRef<HTMLSpanElement>(null);
  const [tilt, right, lower] = HANGS[order % HANGS.length];
  const seen = hotspots.filter(({ done }) => done).length;
  const progress = !visited ? '未到' : seen ? `看过${countOf(seen)}处` : '尚未细看';
  const here = locked ? [] : people;

  const enter = ({ currentTarget }: MouseEvent<HTMLElement>) => {
    if (locked) {
      // What is in the way is written below it.
      feedback('locked', 'warning');
      hint.current!.animate({ opacity: [1, 0.2, 1], ...(!reducedMotion && { scale: [1, 1.09, 1] }) }, { duration: 420, easing: 'ease-out' });
      if (!reducedMotion) currentTarget.animate({ rotate: ['0deg', '-1.5deg', '1.3deg', '-.7deg', '0deg'] }, 300);
      return;
    }
    feedback('page');
    if (!reducedMotion) currentTarget.animate({ transform: 'scale(1.12)' }, { duration: 300, easing: 'ease-in', fill: 'forwards' });
    go('scene', { id });
  };
  // The large picture has a head start of one tap.
  const hurry = () => {
    if (locked || !asset) return;
    void preload([asset.src]).then(() => release([asset.src]));
  };

  const label = [
    name,
    locked ? `上锁。${lockedHint}` : exhausted ? `${progress}，已勘` : progress,
    here.length > 0 && `此处有${here.map(person => person.name).join('、')}`,
    fresh && '有新内容',
  ].filter(Boolean).join('，');
  return (
    <li className="place" style={{ '--right': right, '--lower': lower, '--order': order } as CSSProperties}>
      <button
        type="button"
        aria-label={label}
        aria-disabled={locked || undefined}
        className="place-button"
        onPointerDown={hurry}
        onClick={enter}
      >
        <span className="place-photo">
          <Photo small asset={asset} dim={!visited} sealed={locked} tilt={tilt} className="size-full" />
          <Pin className="top-1 left-1/2" />
          {here.length > 0 && (
            <span className="place-people">
              {here.map((person, i) => (
                <Portrait key={person.id} sprites={sprites?.[person.id]} tilt={i % 2 ? 4 : -3} className="w-[34px] [--border:3px] not-first:-ml-[7px] regular:w-[54px]" />
              ))}
            </span>
          )}
          {exhausted && <Stamp chit kind="seen" className="top-[9%] -left-[9px] [--stamp:29px] regular:-left-[14px] regular:[--stamp:46px]" />}
          {fresh && <Dab className="-top-[5px] -right-1 size-[15px]" />}
        </span>
        <span className="place-name">
          {/* The stamp on the photograph says as much as the count, and leaves the photograph more room. */}
          <Slip size="caption" title={name} sub={locked || exhausted ? undefined : progress} className="compact:px-[9px]" />
          {locked && <span ref={hint} className="place-hint">{lockedHint}</span>}
        </span>
      </button>
    </li>
  );
}
