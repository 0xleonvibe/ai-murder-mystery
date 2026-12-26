'use client';

// Decodes pictures before they are shown, so that no screen assembles itself in front of the player. One at a time,
// because several large ones at once make a tablet drop frames. Nothing here fails: a picture that does not arrive holds
// nobody up, and the screen shows its placeholder.

import { useEffect, useState } from 'react';

import type { ImageAsset } from '@/types/case';

/** The expressions of one person, two scenes and a key visual. Older ones go first, whoever holds them. */
const MAX_HELD = 10;
const PATIENCE_MS = 8000;

interface Held {
  image: HTMLImageElement;
  holders: number;
  ready: Promise<void>;
}

const held = new Map<string, Held>();
let queue: Promise<void> = Promise.resolve();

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
  const entry = held.get(url) ?? enqueue(url);
  entry.holders += 1;
  // The order of the map is the order of use.
  held.delete(url);
  held.set(url, entry);
  if (held.size > MAX_HELD) {
    const [oldest] = held;
    drop(...oldest);
  }
  return entry.ready;
}

function enqueue(url: string): Held {
  const entry: Held = { image: new Image(), holders: 0, ready: queue.then(() => decode(url, entry)) };
  queue = entry.ready;
  return entry;
}

async function decode(url: string, { image, holders }: Held): Promise<void> {
  if (!holders) return;
  image.src = url;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const given = new Promise<void>(resolve => { timer = setTimeout(resolve, PATIENCE_MS); });
  await Promise.race([image.decode().catch(() => {}), given]);
  clearTimeout(timer);
}

function drop(url: string, entry: Held): void {
  if (held.get(url) !== entry) return;
  held.delete(url);
  entry.holders = 0;
  // Gives the memory back now and not at the next garbage collection.
  entry.image.removeAttribute('src');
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
