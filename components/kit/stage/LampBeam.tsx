'use client';

import { motion, useTransform, type MotionValue } from 'motion/react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';

import type { ImageAsset } from '@/types/case';

import './LampBeam.css';
import { loadPicture } from './picture';

interface LampBeamProps {
  active: boolean;
  /** Where the light falls, in px of the container. Pass motion values to follow a finger without rendering. */
  x: number | MotionValue<number>;
  y: number | MotionValue<number>;
}

/** What fills the container, if that is a picture: the light then brings out what is dark in it. Set by <ScenePan>. */
export const LitPicture = createContext<ImageAsset | undefined>(undefined);

const SIZE = 1024;

/** Night falls over the container, and a lamp lights the spot at x, y. */
export function LampBeam({ active, x, y }: LampBeamProps) {
  const picture = useContext(LitPicture);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [burning, setBurning] = useState(active); // until it has gone out completely
  if (active && !burning) setBurning(true);

  // A canvas keeps its 1024 px and is enlarged while compositing. An <img> of this size on screen would be rasterised
  // anew at several thousand px, just to move a soft gradient around.
  useEffect(() => onceLoaded('/ui/stage/beam.webp', night => canvas.current!.getContext('2d')?.drawImage(night, 0, 0)), []);

  return (
    <div aria-hidden className="lamp-beam" data-active={active || undefined} onTransitionEnd={() => setBurning(active)}>
      {burning && picture && <Lens src={picture.src} x={x} y={y} />}
      <motion.div className="lamp-beam-spot" style={{ x, y }}>
        <canvas ref={canvas} width={SIZE} height={SIZE} className="lamp-beam-night" />
      </motion.div>
    </div>
  );
}

const valueOf = (at: number | MotionValue<number>) => (typeof at === 'number' ? at : at.get());

/** A hole through which the same picture is seen in a better light. It moves, and what is behind it stays where it is. */
function Lens({ src, x, y }: { src: string } & Omit<LampBeamProps, 'active'>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const back = { x: useTransform(() => -valueOf(x)), y: useTransform(() => -valueOf(y)) };
  useEffect(() => onceLoaded(src, picture => {
    paintLit(canvas.current!, picture);
    canvas.current!.animate({ opacity: [0, 1] }, 140);
  }), [src]);
  return (
    <motion.div className="lamp-beam-spot" style={{ x, y }}>
      <div className="lamp-beam-lens"><motion.canvas ref={canvas} style={back} /></div>
    </motion.div>
  );
}

/** Screened with itself, a picture opens up in the shadows and keeps its lights. */
function paintLit(target: HTMLCanvasElement, picture: HTMLImageElement): void {
  const { naturalWidth: width, naturalHeight: height } = picture;
  Object.assign(target, { width, height });
  const context = target.getContext('2d');
  if (!context) return;
  context.drawImage(picture, 0, 0);
  context.globalCompositeOperation = 'screen';
  context.drawImage(picture, 0, 0);
  context.globalCompositeOperation = 'multiply';
  context.fillStyle = '#fff0d8';
  context.fillRect(0, 0, width, height);
}

/** Without the picture there is only less to see. Returns a function that calls it off. */
function onceLoaded(src: string, then: (picture: HTMLImageElement) => void): () => void {
  let wanted = true;
  loadPicture(src).then(picture => { if (wanted) then(picture); }, () => undefined);
  return () => { wanted = false; };
}
