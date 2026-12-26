'use client';

import { cn } from '@/lib/utils';
import type { ImageAsset } from '@/types/case';

import type { SpriteSet } from './stage/figure';
import { Sprite } from './stage/Sprite';
import { Words } from './Words';

interface PortraitProps {
  /** `CaseAssets.sprites[id]`. Without any, a figure in the dark is shown, or the `initial`. */
  sprites?: SpriteSet;
  /** A painting to use instead: there are no sprites of the victim. */
  painting?: ImageAsset;
  /** Printed on the border, below the picture. */
  name?: string;
  /** Degrees. */
  tilt?: number;
  /** Out of the light: another one of them is being looked at. */
  dim?: boolean;
  /** One letter in wood type, for cases that may have no pictures at all. */
  initial?: string;
  className?: string;
}

/** 证件照: head and shoulders in front of a grey cloth, the way a photograph is stuck on a file. As wide as its container. */
export function Portrait({ sprites, painting, name, tilt, dim, initial, className }: PortraitProps) {
  const letter = painting || sprites ? undefined : initial;
  return (
    <span className={cn('portrait', className)} data-dim={dim || undefined} style={{ rotate: tilt ? `${tilt}deg` : undefined }}>
      <span className="portrait-plate" data-bare={letter && true}>
        {letter ? <b aria-hidden className="woodtype">{letter}</b>
          // eslint-disable-next-line @next/next/no-img-element -- already sized and compressed by the asset pipeline
          : painting ? <img src={painting.sm ?? painting.src} alt="" draggable={false} />
            : <Sprite sprites={sprites} crop="face" small />}
      </span>
      {name && <span className="portrait-name"><Words text={name} /></span>}
    </span>
  );
}
