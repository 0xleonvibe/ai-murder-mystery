'use client';

import { useMotionValue } from 'motion/react';
import { useLayoutEffect, useRef, useState } from 'react';

import { LampBeam } from '@/components/kit';
import type { Point } from './box';

interface LamplightProps {
  active: boolean;
  /** Shines on this point of the picture, in percent, and leaves more of the rest to be seen. Without it: into the middle of whatever is in view. */
  on?: Point;
}

/** The lamp when no finger is holding it. Lies in the picture, below the marks. */
export function Lamplight({ active, on }: LamplightProps) {
  const x = useMotionValue(0), y = useMotionValue(0);
  const place = useRef<HTMLDivElement>(null);
  // It goes out where it was, and no darker than it was.
  const [target, setTarget] = useState(on);
  if (active && (target?.x !== on?.x || target?.y !== on?.y)) setTarget(on);

  useLayoutEffect(() => {
    const picture = place.current!.closest<HTMLElement>('.scene-picture')!, view = picture.closest<HTMLElement>('.scene-view')!;
    if (!active) return;
    const aim = () => {
      x.set(target ? (target.x / 100) * picture.offsetWidth : view.scrollLeft - picture.offsetLeft + view.clientWidth / 2);
      y.set(target ? (target.y / 100) * picture.offsetHeight : view.scrollTop + view.clientHeight * 0.46);
    };
    aim();
    const sizes = new ResizeObserver(aim);
    sizes.observe(picture);
    view.addEventListener('scroll', aim, { passive: true });
    return () => {
      sizes.disconnect();
      view.removeEventListener('scroll', aim);
    };
  }, [active, target, x, y]);

  return <div ref={place} className="search-lamp" data-soft={target ? true : undefined}><LampBeam active={active} x={x} y={y} /></div>;
}
