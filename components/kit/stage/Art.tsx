'use client';

import { useRef, type CSSProperties } from 'react';

import { cn } from '@/lib/utils';
import type { ImageAsset } from '@/types/case';

import './Art.css';
import { useArrival, useLayers } from './layers';
import { useSecondTake } from './useSecondTake';

interface ArtProps {
  asset: ImageAsset;
  /** The soft version of a scene: the backdrop behind a portrait. */
  blur?: boolean;
  /** 0–1, how much of the night lies over it. */
  dim?: number;
  className?: string;
}

/** A picture that fills its container. A new `asset` fades in over the old one. */
export function Art({ asset, blur = false, dim, className }: ArtProps) {
  const { layers, cover } = useLayers({ asset, blur }, item => `${item.asset.src} ${item.blur}`);
  return (
    <div aria-hidden className={cn('art', className)}>
      {layers.map(({ id, item }) => (
        <ArtLayer key={id} {...item} first={id === 0} onCover={() => cover(id)} />
      ))}
      {dim !== undefined && <i className="art-night" style={{ opacity: dim }} />}
    </div>
  );
}

interface ArtLayerProps {
  asset: ImageAsset;
  blur: boolean;
  /** Nothing below it: its placeholder is there from the start. */
  first: boolean;
  onCover: () => void;
}

/** Decoded this fast, the first picture was in the cache. It would be odd to see it fade in. */
const CACHED_MS = 90;

function ArtLayer({ asset, blur, first, onCover }: ArtLayerProps) {
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const src = (blur && asset.blur) || asset.src;
  const { take, onLost } = useSecondTake(src);
  const arrival = useArrival(layer, {
    take,
    patience: first ? CACHED_MS : undefined,
    onDecoded: picture => { if (canvas.current) paintSoft(canvas.current, picture); },
    onLost,
    onCover,
  });
  const frame = { '--ratio': asset.w / asset.h, '--focus': (asset.focusX ?? 50) / 100, background: backgroundOf(asset.placeholder) } as CSSProperties;
  return (
    <div ref={layer} className="art-layer" data-shown={first || arrival !== 'waiting' || undefined} data-arrival={arrival}>
      <div className="art-frame" style={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed by the asset pipeline */}
        <img key={take} src={src} alt="" draggable={false} hidden={blur} />
        {blur && <canvas ref={canvas} />}
      </div>
    </div>
  );
}

function backgroundOf(placeholder = 'transparent'): string {
  return placeholder.startsWith('data:') ? `url("${placeholder}") 0 0 / 100% 100%` : placeholder;
}

/**
 * Enlarged by the browser, 320 px would show their grid and the blocks of the compression. Reduced and then doubled in
 * steps they turn into smooth gradients, in a canvas small enough to keep.
 */
function paintSoft(target: HTMLCanvasElement, picture: HTMLImageElement): void {
  const ratio = picture.naturalWidth / picture.naturalHeight;
  let from: CanvasImageSource = picture;
  for (const width of [160, 320, 640]) {
    const step = width === 640 ? target : document.createElement('canvas');
    step.width = width;
    step.height = Math.round(width / ratio);
    const context = step.getContext('2d');
    if (!context) return;
    context.imageSmoothingQuality = 'high';
    context.drawImage(from, 0, 0, step.width, step.height);
    from = step;
  }
}
