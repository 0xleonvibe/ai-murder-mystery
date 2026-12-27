'use client';

// Fetches and decodes pictures before they are shown, so that no screen assembles itself in front of the player. Nothing
// here fails: a picture that does not arrive holds nobody up, and the screen shows its placeholder.

import { useEffect, useState } from 'react';

import type { ImageAsset } from '@/types/case';

import { wait } from '../math.ts';

/** The expressions of one person, two scenes and a key visual. Older ones go first, whoever holds them. */
const MAX_HELD = 10;
const PATIENCE_MS = 8000;

/**
 * Two at a time, or a slow line would be idle until the server has heard of the next one. A browser opens only six
 * connections to a server: with the event stream, a sound and a part of the typeface that leaves one for the player.
 */
const download = turns(2);
/** One at a time, because several large ones at once make a tablet drop frames. */
const decode = turns(1);

interface Held {
  image: HTMLImageElement;
  holders: number;
  /** It can be shown at once, or is given up. */
  ready?: Promise<void>;
}

const held = new Map<string, Held>();

/** Resolves when all of them can be shown at once, or are given up. Has to be followed by a `release` some time. */
export async function preload(urls: readonly string[]): Promise<void> {
  await Promise.all(urls.map(hold));
}

export function release(urls: readonly string[]): void {
  for (const url of urls) {
    const entry = held.get(url);
    if (!entry) continue;
    entry.holders -= 1;
    // A moment later, in case the next screen asks for the same picture.
    queueMicrotask(() => { if (entry.holders <= 0) drop(url, entry); });
  }
}

function hold(url: string): Promise<void> {
  const entry: Held = held.get(url) ?? { image: new Image(), holders: 0 };
  entry.holders += 1;
  // The order of the map is the order of use.
  held.delete(url);
  held.set(url, entry);
  if (held.size > MAX_HELD) {
    const [oldest] = held;
    drop(...oldest);
  }
  return entry.ready ??= load(url, entry);
}

async function load(url: string, entry: Held): Promise<void> {
  const { image } = entry;
  await download(async () => {
    if (!entry.holders) return;
    const arrival = new Promise(resolve => { image.onload = image.onerror = resolve; });
    image.src = url;
    await inTime(arrival);
  });
  // One that is still on its way would only keep the others from being decoded.
  if (image.complete) await decode(() => inTime(image.decode()));
}

const inTime = (step: Promise<unknown>) => Promise.race([step.catch(() => undefined), wait(PATIENCE_MS)]);

/** Runs as many steps at once as there are places, first come, first served. */
function turns(places: number): (step: () => Promise<unknown>) => Promise<void> {
  const waiting: (() => void)[] = [];
  return async step => {
    if (places) places -= 1;
    else await new Promise<void>(enter => { waiting.push(enter); });
    await step();
    const next = waiting.shift();
    if (next) next();
    else places += 1;
  };
}

function drop(url: string, entry: Held): void {
  if (held.get(url) !== entry) return;
  held.delete(url);
  entry.holders = 0;
  // Gives the memory back now and not at the next garbage collection. Without the attribute, Chrome would keep the element.
  entry.image.src = '';
}

/** Holds pictures while the component is on screen. true once they can be shown, or are given up. */
export function usePreload(urls: readonly string[]): boolean {
  const wanted = urls.join(' ');
  const [ready, setReady] = useState('');
  useEffect(() => {
    let current = true;
    const list = wanted.split(' ').filter(Boolean);
    void preload(list).then(() => { if (current) setReady(wanted); });
    return () => {
      current = false;
      release(list);
    };
  }, [wanted]);
  return ready === wanted;
}

/** The file to use for a picture that is shown `cssWidth` pixels wide: the half-size one wherever that is enough. */
export function imageFor(asset: ImageAsset, cssWidth: number): string {
  // More than two pixels per point cannot be told apart and cost four times the memory. The server assumes a tablet.
  const needed = cssWidth * Math.min(globalThis.devicePixelRatio ?? 2, 2);
  return asset.sm && needed <= asset.w * 0.55 ? asset.sm : asset.src;
}
