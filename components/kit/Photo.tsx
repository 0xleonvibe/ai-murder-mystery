'use client';

import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/lib/utils';
import type { ImageAsset } from '@/types/case';

import { useSecondTake } from './stage/useSecondTake';
import { Stamp } from './Stamp';

interface PhotoProps {
  /** Without one, and until it can be loaded, an unexposed print is shown. */
  asset?: ImageAsset;
  /** Degrees. A photograph is never pinned quite straight. */
  tilt?: number;
  /** `print` looks like a halftone plate from a file. */
  tone?: 'color' | 'print';
  /** Uses the half-size version: lists, trays, maps. */
  small?: boolean;
  /** Out of the light: nobody has been there yet, or another one of them is being looked at. */
  dim?: boolean;
  /** Tied up and sealed with a strip of paper: not to be opened yet. */
  sealed?: boolean;
  className?: string;
  /** Lies on the print: a `<Stamp chit>`. */
  children?: ReactNode;
}

/** A photograph with a white border. It takes the shape of the picture unless `className` gives it another. What it shows is said next to it. */
export function Photo({ asset, tilt, tone = 'color', small, dim, sealed, className, children }: PhotoProps) {
  const src = asset && (small ? (asset.sm ?? asset.src) : asset.src);
  const { isLost, take, onLost } = useSecondTake(src);
  const style = { rotate: tilt ? `${tilt}deg` : undefined, '--shape': asset && `${asset.w} / ${asset.h}` } as CSSProperties;
  return (
    <figure className={cn('photo', className)} data-tone={tone} data-dim={dim || undefined} data-sealed={sealed || undefined} style={style}>
      {src && !isLost
        // eslint-disable-next-line @next/next/no-img-element -- already sized and compressed by the asset pipeline
        ? <img key={take} src={src} alt="" loading={small ? 'lazy' : undefined} decoding="async" draggable={false} onError={onLost} />
        : <span className="photo-blank" />}
      {sealed && <><i aria-hidden className="photo-cords" /><Stamp kind="sealed" chit className="photo-strip" /></>}
      {children}
    </figure>
  );
}
