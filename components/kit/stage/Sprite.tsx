'use client';

import { useRef, useState, type CSSProperties } from 'react';

import { cn } from '@/lib/utils';
import type { Emotion, ImageAsset } from '@/types/case';

import { useTheme } from '../theme';
import { faceOf, headCentre, spriteFor, strangerOf, type SpriteSet } from './figure';
import { useArrival, useLayers } from './layers';
import './Sprite.css';
import { useSecondTake } from './useSecondTake';

interface SpriteProps {
  /** `CaseAssets.sprites[id]`. Without any, a figure in the dark is shown. */
  sprites?: SpriteSet;
  emotion?: Emotion;
  /** How much of the figure is in view: all of it, down to the waist, or the face. */
  crop?: 'full' | 'half' | 'face';
  /** `aside` leaves room for a <Sheet>: next to it, or above it on an upright screen. */
  align?: 'center' | 'aside';
  /** 0–1, how much in the dark. */
  dim?: number;
  /** In a button: steps into the light as soon as that is touched, or has the focus. */
  lit?: boolean;
  /** Leans towards the listener. */
  speaking?: boolean;
  /** One of several: the half-size picture, which fades out at the bottom, and no movement of its own. */
  small?: boolean;
  className?: string;
}

/** A character. Give it the whole stage to stand in: `half` and `face` are cut off at the edges of the container. */
export function Sprite({ sprites, emotion = 'neutral', crop = 'half', align = 'center', dim, lit, speaking, small, className }: SpriteProps) {
  const theme = useTheme();
  const wanted = spriteFor(theme, sprites, emotion);
  const [seen, setSeen] = useState<ImageAsset>();
  const { isLost, onLost } = useSecondTake(srcOf(wanted, small));
  // Until it comes whoever is there keeps their last face, and nobody is ever missing altogether.
  const asset = isLost ? (seen ?? strangerOf(theme)) : wanted;
  const { layers, cover } = useLayers(asset, ({ src }) => src);
  // The body moves together with the face, not while its picture is still loading.
  const [pose, setPose] = useState(emotion);
  if (pose !== emotion && seen?.src === asset.src) setPose(emotion);
  return (
    <div
      aria-hidden
      className={cn('sprite', className)}
      data-crop={crop}
      data-align={align}
      data-emotion={pose}
      data-lit={lit || undefined}
      data-speaking={speaking || undefined}
      data-small={small || undefined}
    >
      <div className="sprite-pose">
        <div className="sprite-breath">
          {layers.map(({ id, item }) => (
            <SpriteLayer
              key={id}
              asset={item}
              small={small}
              dim={dim}
              onArrive={() => setSeen(item)}
              onLost={onLost}
              onCover={() => cover(id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

const srcOf = (asset: ImageAsset, small?: boolean) => (small ? (asset.sm ?? asset.src) : asset.src);

interface SpriteLayerProps {
  asset: ImageAsset;
  small?: boolean;
  dim?: number;
  onArrive: () => void;
  onLost: () => void;
  onCover: () => void;
}

function SpriteLayer({ asset, small, dim, onArrive, onLost, onCover }: SpriteLayerProps) {
  const layer = useRef<HTMLDivElement>(null);
  const [headX, setHeadX] = useState(0.5);
  const arrival = useArrival(layer, {
    onDecoded: picture => {
      setHeadX(headCentre(picture, faceOf(asset)));
      onArrive();
    },
    onLost,
    onCover,
  });
  const src = srcOf(asset, small);
  const place = { '--ratio': asset.w / asset.h, '--face-y': faceOf(asset), '--head-x': headX } as CSSProperties;
  return (
    <div ref={layer} className="sprite-layer" style={place} data-arrival={arrival}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed by the asset pipeline */}
      <img src={src} alt="" draggable={false} />
      {dim !== undefined && <i className="sprite-night" style={{ '--dim': dim, maskImage: `url("${src}")` } as CSSProperties} />}
    </div>
  );
}
