'use client';

import { Photo, Sprite, type SpriteSet } from '@/components/kit';
import { cn } from '@/lib/utils';
import type { ImageAsset } from '@/types/case';

import './IdPhoto.css';

interface IdPhotoProps {
  sprites?: SpriteSet;
  /** A painting to use instead: there are no sprites of the victim. */
  painting?: ImageAsset;
  tilt?: number;
  className?: string;
}

/** Head and shoulders in front of a grey cloth, the way a photograph is stuck on a file. */
export function IdPhoto({ sprites, painting, tilt, className }: IdPhotoProps) {
  return (
    <Photo small asset={painting} tilt={tilt} className={cn('id-photo', className)}>
      {!painting && <span className="id-photo-plate"><Sprite sprites={sprites} crop="face" small /></span>}
    </Photo>
  );
}
