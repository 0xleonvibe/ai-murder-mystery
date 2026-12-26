'use client';

import { animate, useIsPresent, useMotionValue } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';

import { Art, Dab, feedback, LampBeam, rowOf, Slip, Sprite, spriteFor, useStage } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import { usePreload } from '@/lib/client/preload';
import { useUnseen } from '@/lib/client/unseen';
import type { Id } from '@/types/case';

import { useView } from '../useView';
import './LineUp.css';

/** How long the lamp takes to get to somebody. */
const TURN_S = 0.4;

/** 0–1, how much in the dark. Whoever has been talked to stands out: that is what the first visit is rewarded with. */
const STRANGER = 0.48, KNOWN = 0.16;

/** For LineUp.css: how wide the words on a label are, in small letters, when what somebody is takes one, two or three rows. */
function measure(name: string, title: string): CSSProperties {
  const [one, two, three] = [1, 2, 3].map(rows => Math.max(NAME_SIZE * [...name].length, rowOf(title, rows)));
  return { '--one': one, '--two': two, '--three': three } as CSSProperties;
}
/** A letter of the name is so much larger than one of the small letters below it. */
const NAME_SIZE = 1.25;

/** 问话, with nobody chosen yet: they all stand in the dark until the lamp is turned on one of them. */
export function LineUp() {
  const { assets, case: { theme }, suspects } = useView();
  const { layout, reducedMotion } = useStage();
  const { go } = useNav();
  const unseen = useUnseen().talk;
  const [lit, setLit] = useState<Id>();
  const x = useMotionValue(0), y = useMotionValue(0);
  usePreload(suspects.map(({ id, mood }) => spriteFor(theme, assets?.sprites[id], mood).src));

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Whoever goes elsewhere meanwhile is not called back. And who comes back before this page is quite gone finds it as
  // it was, with somebody still in the light.
  const here = useIsPresent();
  const [wasHere, setWasHere] = useState(here);
  if (here !== wasHere) {
    setWasHere(here);
    if (here) setLit(undefined);
  }
  useEffect(() => () => clearTimeout(timer.current), [here]);

  const call = (id: Id) => ({ currentTarget }: MouseEvent<HTMLElement>) => {
    feedback('lamp');
    if (reducedMotion) return go('person', { id });
    const place = currentTarget.getBoundingClientRect(), stage = currentTarget.closest('.talk-lineup')!.getBoundingClientRect();
    if (!lit) {
      // It comes from the detective's side of the room.
      x.set(stage.width / 2);
      y.set(stage.height);
    }
    const way = { duration: TURN_S, ease: [0.16, 0.84, 0.28, 1] as const };
    animate(x, place.left + place.width / 2 - stage.left, way);
    animate(y, place.top + place.height * 0.32 - stage.top, way);
    setLit(id);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go('person', { id }), TURN_S * 1000);
  };

  return (
    <div className="talk-lineup">
      {assets && <Art asset={assets.keyart} blur dim={0.5} />}
      <h1 className="sr-only">找谁问话</h1>
      <ul style={{ '--count': suspects.length } as CSSProperties}>
        {suspects.map(({ id, name, title, met, mood }, i) => (
          <li key={id} style={{ '--n': i } as CSSProperties}>
            <button type="button" className="suspect" data-stranger={(!met && id !== lit) || undefined} data-lit={id === lit || undefined} onClick={call(id)}>
              <Sprite
                small
                lit
                sprites={assets?.sprites[id]}
                emotion={mood}
                crop={layout === 'tall' ? 'half' : 'full'}
                dim={id === lit ? 0 : met ? KNOWN : STRANGER}
                className="suspect-figure"
              />
              <span className="suspect-name" style={measure(name, title)}>
                <Slip title={name} sub={title} className="suspect-slip" />
                {!met && <span className="sr-only">还没问过话</span>}
                {unseen.includes(id) && <Dab className="top-px right-px" />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <LampBeam active={lit !== undefined} x={x} y={y} />
    </div>
  );
}
