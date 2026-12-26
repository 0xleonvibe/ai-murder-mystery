'use client';

import { animate, motion, useMotionValue, useTransform, type MotionValue, type PanInfo } from 'motion/react';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

import type { ImageAsset, ScoreView, ThemeKey } from '@/types/case';

import { feedback } from './feedback';
import { useStage } from './Stage';
import { Volume } from './Volume';

interface ShelfVolume {
  id: string;
  theme: ThemeKey;
  title: string;
  art?: ImageAsset;
  rank?: ScoreView['rank'];
}

interface ShelfProps {
  volumes: readonly ShelfVolume[];
  /** Index of the volume in hand. */
  current: number;
  onTurn: (index: number) => void;
}

/** Degrees a volume is turned away when it is not the one in hand. */
const TURNED = 46;
/** So many on either side are there, one more than can be seen: its picture has arrived before it comes into view. */
const LAID_OUT = 2;
/** Fraction of a volume that a flick is worth, per px/s. */
const FLICK = 0.0006;
const TURN = { type: 'spring', stiffness: 210, damping: 30 } as const, AT_ONCE = { duration: 0 };

/**
 * 案卷架: the volumes stand side by side like the panels of a folding screen. The one in hand faces you and fills the
 * stage, its neighbours are turned away at the edges. Swipe, tap a neighbour, or use the arrow keys. Whatever lies over
 * it without being a control needs `pointer-events: none`, or a swipe that starts there is lost.
 */
export function Shelf({ volumes, current, onTurn }: ShelfProps) {
  const turn = useStage().reducedMotion ? AT_ONCE : TURN;
  const shelf = useRef<HTMLDivElement>(null);
  const position = useMotionValue(current);
  const grabbedAt = useRef(current);

  useEffect(() => {
    // Farther than the volumes that are laid out, there would be nothing to see on the way.
    if (Math.abs(current - position.get()) > LAID_OUT) position.jump(current);
    const turning = animate(position, current, turn);
    return () => turning.stop();
  }, [position, current, turn]);

  const turnTo = (index: number) => {
    const next = Math.max(0, Math.min(volumes.length - 1, index));
    if (next !== current) {
      feedback('page');
      onTurn(next);
    } else animate(position, current, turn);
  };
  const width = () => shelf.current?.clientWidth ?? 1;
  const onPan = (_: unknown, { offset }: PanInfo) => {
    const at = grabbedAt.current - offset.x / width(), last = volumes.length - 1;
    // Beyond the first and the last one it gives way, but only a little.
    position.set(at < 0 ? at * 0.25 : at > last ? last + (at - last) * 0.25 : at);
  };
  const onPanEnd = (_: unknown, { offset, velocity }: PanInfo) => {
    const moved = -offset.x / width() - velocity.x * FLICK;
    turnTo(current + (Math.abs(moved) > 0.28 ? Math.sign(moved) : 0));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') turnTo(current - 1);
    if (event.key === 'ArrowRight') turnTo(current + 1);
  };

  return (
    <motion.div
      ref={shelf}
      role="group"
      aria-label="案卷"
      tabIndex={0}
      className="shelf"
      onPanStart={() => { grabbedAt.current = position.get(); }}
      onPan={onPan}
      onPanEnd={onPanEnd}
      onKeyDown={onKeyDown}
    >
      <p className="sr-only" aria-live="polite">{`${volumes[current]?.title}，第 ${current + 1} 本，共 ${volumes.length} 本`}</p>
      {volumes.map((volume, index) => (Math.abs(index - current) > LAID_OUT ? null : (
        <Panel key={volume.id} position={position} index={index}>
          <Volume
            theme={volume.theme}
            title={volume.title}
            art={volume.art}
            rank={volume.rank}
            turn={index < current ? 'left' : index > current ? 'right' : 'facing'}
            onPress={index === current ? undefined : () => turnTo(index)}
          />
        </Panel>
      )))}
    </motion.div>
  );
}

/** Turns about the edge it shares with its neighbour, so that the two never come apart, and away from the lamp. */
function Panel({ position, index, children }: { position: MotionValue<number>; index: number; children: ReactNode }) {
  const away = useTransform(position, at => Math.max(-1.2, Math.min(1.2, index - at)));
  const transform = useTransform(away, by => `translateX(${by * 100}%) rotateY(${by * TURNED}deg)`);
  const transformOrigin = useTransform(away, by => (by < 0 ? '100% 50%' : '0% 50%'));
  const visibility = useTransform(away, by => (Math.abs(by) < 1.2 ? 'visible' : 'hidden'));
  const opacity = useTransform(away, by => Math.min(1, Math.abs(by)));
  return (
    <motion.div className="shelf-panel" style={{ transform, transformOrigin, visibility }}>
      {children}
      <motion.i className="shelf-shade" style={{ opacity }} />
    </motion.div>
  );
}
