'use client';

import { useEffect, useState, type CSSProperties } from 'react';

import { loadFont } from '@/lib/client/fonts';
import { wait } from '@/lib/math';
import type { ImageAsset, ThemeKey } from '@/types/case';

import { faceOf, headCentre, strangerOf } from './figure';
import { loadPicture } from './picture';

export const OATH = ['以上所述', '句句属实'];
export const SCRAPS = ['scrap-1', 'scrap-2', 'scrap-3', 'scrap-4', 'scrap-5', 'scrap-6'];

const SHARED = ['tear-top-mask', 'tear-top-core', 'tear-top-cast', 'tear-bot-mask', 'tear-bot-core', 'tear-bot-cast', 'dust', ...SCRAPS];
const THEMED = ['taut', 'snap-1', 'snap-2', 'snap-3', 'snap-4', 'stamp-untrue'];

const PATIENCE_MS = 4000;
const FONT_PATIENCE_MS = 1500;

/** What <Tear> shows, with every picture ready to be drawn. */
export interface Scene {
  person: ImageAsset;
  /** Where the head is in that picture, 0–1. */
  headX: number;
  /** Missing if the card has no picture, or if it is not to be had. */
  photo?: ImageAsset;
}

/** Call it when a conversation begins, and the first lie does not have to wait for its pictures. */
export async function preloadTear(theme: ThemeKey): Promise<void> {
  await Promise.all([
    ...SHARED.map(name => loadPicture(`/ui/${name}.webp`)),
    ...THEMED.map(name => loadPicture(themed(theme, name))),
    Promise.race([loadFont(OATH.join('')), wait(FONT_PATIENCE_MS)]),
  ]);
}

export function themed(theme: ThemeKey, name: string): string {
  return `/ui/${theme}/${name}.webp`;
}

export const pictureOf = (theme: ThemeKey, name: string): CSSProperties => ({ backgroundImage: `url(${themed(theme, name)})` });

/** undefined while it is loading. `lost` is for good: something is missing, or took too long. */
export function useScene(theme: ThemeKey, sprite: ImageAsset, asset: ImageAsset | undefined): Scene | 'lost' | undefined {
  const [scene, setScene] = useState<Scene | 'lost'>();
  // As they are on mount: one performance, one cast.
  const [cast] = useState({ theme, sprite, asset });

  useEffect(() => {
    let gone = false;
    void Promise.race([assemble(cast), wait(PATIENCE_MS).then(() => 'lost' as const)])
      .catch(() => 'lost' as const)
      .then(result => { if (!gone) setScene(result); });
    return () => { gone = true; };
  }, [cast]);
  return scene;
}

async function assemble({ theme, sprite, asset }: { theme: ThemeKey; sprite: ImageAsset; asset?: ImageAsset }): Promise<Scene> {
  const [face, photo] = await Promise.all([
    appear(sprite).catch(() => appear(strangerOf(theme))),
    asset && loadPicture(asset.sm ?? asset.src).then(() => asset, () => undefined),
    preloadTear(theme),
  ]);
  return { ...face, photo };
}

async function appear(person: ImageAsset): Promise<Pick<Scene, 'person' | 'headX'>> {
  return { person, headX: headCentre(await loadPicture(person.src), faceOf(person)) };
}
