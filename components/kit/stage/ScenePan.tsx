'use client';

import { useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react';

import { usePress } from '@/lib/client/use-press';
import type { ImageAsset } from '@/types/case';

import { Art } from './Art';
import { LampBeam, LitPicture } from './LampBeam';
import './ScenePan.css';
import { useDrag } from './useDrag';
import { useLamp } from './useLamp';
import { useSweep } from './useSweep';

interface ScenePanProps {
  /** Another place needs another `key`: it starts at its own point of interest. */
  asset: ImageAsset;
  /** Spots and marks, placed by `left` and `top` in percent of the picture. */
  children?: ReactNode;
  /**
   * The first and the last thing to find, in percent across the picture. It rests with both in sight, if it can, and
   * glides there as soon as they are known.
   */
  sight?: readonly [from: number, to: number];
  /** Sweeps across the picture once, so that nobody misses that there is more of it. Any touch ends it. */
  autoPan?: boolean;
  /**
   * A tap beside the children, in percent of the picture. `picture` is its size in px, to measure distances with. What
   * is only there to be seen should not be in the way: `pointer-events: none`.
   */
  onMiss?: (at: { x: number; y: number }, picture: { width: number; height: number }) => void;
  /**
   * Switches the lamp on: while a finger is held down, the scene goes dark around it. Called when that begins and
   * ends; `data-lit` on the root says the same to the styles of the children, which stay above the dark.
   */
  onLight?: (lit: boolean) => void;
}

const isOnChild = (element: Element) => element.closest('.scene-picture > :not(.scene-art)') !== null;

/**
 * A place to search. The picture fills the screen; what does not fit is a native scroller to swipe through. It also
 * scrolls far enough for the left edge to come out from behind the navigation.
 */
export function ScenePan({ asset, children, sight, autoPan, onMiss, onLight }: ScenePanProps) {
  const view = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const endSweep = useSweep(view, picture, { focusX: asset.focusX, sight, opening: autoPan });
  const lamp = useLamp(view, picture, onLight);
  const drag = useDrag(view);

  const press = usePress({
    onTap: ({ target, clientX, clientY }: MouseEvent) => {
      if (isOnChild(target as Element)) return;
      const { left, top, width, height } = picture.current!.getBoundingClientRect();
      onMiss?.({ x: ((clientX - left) / width) * 100, y: ((clientY - top) / height) * 100 }, { width, height });
    },
    onHoldStart: onLight && (() => lamp.light(true)),
    onHoldEnd: () => lamp.light(false),
  });

  return (
    <div className="scene" data-lit={lamp.lit || undefined}>
      <div
        ref={view}
        className="scene-view"
        {...press}
        onPointerDownCapture={event => {
          endSweep();
          lamp.follow(event);
          drag.start(event);
        }}
        onPointerMove={event => {
          lamp.follow(event);
          if (!lamp.lit) drag.move(event);
        }}
        onWheel={event => {
          endSweep();
          drag.turn(event);
        }}
        onFocusCapture={endSweep}
      >
        <div ref={picture} className="scene-picture" style={{ '--ratio': asset.w / asset.h } as CSSProperties}>
          <Art asset={asset} className="scene-art" />
          <LitPicture value={asset}>
            {onLight && <LampBeam active={lamp.lit} x={lamp.x} y={lamp.y} />}
            {children}
          </LitPicture>
        </div>
      </div>
    </div>
  );
}
