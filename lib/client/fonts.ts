'use client';

import { useEffect, useState } from 'react';

import { BRAND } from '../brand.ts';
import { TYPEFACE } from '../typeface.ts';
import { onReconnect } from './reconnect.ts';

// Every letter the game is known to show is in one of a few files that were cut for it (app/Typeface.tsx). What nobody can
// foresee, the names of players and what the model makes up, is drawn with the same typeface as its package has it: in a
// hundred slices.

/** Any weight will do: each file is a variable font that holds all of them. */
const OWN = `1em "${TYPEFACE}"`, WHOLE = '1em "Noto Serif SC Variable"';
const PATIENCE_MS = 2500;

const isOwn = ({ family }: FontFace): boolean => family.includes(TYPEFACE);

/**
 * Downloads the parts of the typeface that `text` needs and does not have yet, and then, in the background, what is left of
 * our own files for the screens to come. Call it with the words of a new view, so that no letter is late or changes its
 * shape while it is being read. Whatever did not arrive is asked for again with every call.
 */
export async function loadFont(text: string): Promise<void> {
  await bring(text);
  bringRest().catch(() => undefined);
}

/**
 * Started once by <DeviceRoot>. The name of the game stands for the interface: the file it is in comes first, and only then
 * the list of slices, which hardly ever matters for the first screen.
 */
export function startFont(): () => void {
  const load = () => bring(BRAND.name).then(listSlices);
  load().catch(() => undefined);
  return onReconnect(() => { load().then(bringRest).catch(() => undefined); });
}

/** For titles: false until `text` can be drawn in its real typeface, or has kept the player waiting for too long. */
export function useFontReady(text: string): boolean {
  const [shown, setShown] = useState<string>();
  useEffect(() => {
    let current = true;
    const show = () => { if (current) setShown(text); };
    const timer = setTimeout(show, PATIENCE_MS);
    void bring(text).then(show);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text]);
  return shown === text;
}

async function bring(text: string): Promise<void> {
  await fetchFiles(OWN, text).catch(() => undefined);
  await bringSlices(foreignTo(text));
}

/** One file after the other, so that a sound, a picture and what the player does find the line free. */
async function bringRest(): Promise<void> {
  for (const { status, unicodeRange } of [...document.fonts].filter(isOwn)) {
    if (status !== 'loaded') await fetchFiles(OWN, String.fromCodePoint(parseInt(unicodeRange.slice(2), 16)));
  }
}

/** The letters of `text` that none of our own files has. */
function foreignTo(text: string): string {
  const own = [...document.fonts].filter(isOwn).map(({ unicodeRange }) => unicodeRange).join()
    .replace(/U\+([0-9a-f]+)(?:-([0-9a-f]+))?[,\s]*/gi, (_, from: string, to = from) => `\\u{${from}}-\\u{${to}}`);
  return own ? text.replace(new RegExp(`[${own}]`, 'gu'), '') : text;
}

// ───────────────────────── slices ─────────────────────────

let list: Promise<unknown> | undefined;
/** The letters whose slices have arrived. */
const drawable = new Set<string>();

/** Makes the slices known, 150 KB of rules. From then on the browser fetches by itself what the text on the page needs. */
async function listSlices(): Promise<void> {
  list ??= import('@fontsource-variable/noto-serif-sc/wght.css');
  await list.catch(error => {
    list = undefined;
    throw error;
  });
  // Better no letter for a moment than another one in its place.
  for (const face of document.fonts) if (!isOwn(face)) face.display = 'block';
}

async function bringSlices(letters: string): Promise<void> {
  const missing = [...new Set(letters)].filter(letter => !drawable.has(letter));
  if (!missing.length) return;
  const loadOneByOne = async () => {
    for (let letter = missing.shift(); letter; letter = missing.shift()) {
      await fetchFiles(WHOLE, letter);
      drawable.add(letter);
    }
  };
  // Two slices at a time. A browser has six connections to a server and gives them to fonts first, but on a slow line the
  // event stream, a sound, a picture and what the player does must not wait for all of them.
  await listSlices().then(() => Promise.all([loadOneByOne(), loadOneByOne()])).catch(() => undefined);
}

// ───────────────────────── files that did not arrive ─────────────────────────

/** None while it is loading or if it did not arrive. */
function rulesOf(sheet: CSSStyleSheet): CSSRule[] {
  try {
    return [...sheet.cssRules];
  } catch {
    return [];
  }
}

/**
 * Fetches what these letters need, also if it was lost before. WebKit takes a lost file for a new one as soon as any
 * stylesheet comes or goes, and remembers only when it is asked for: then it takes a second time.
 */
async function fetchFiles(font: string, letters: string): Promise<void> {
  renewLost();
  await document.fonts.load(font, letters).catch(() => {
    renewLost();
    return document.fonts.load(font, letters);
  });
}

/** The browser never asks again for a file, unless the rule that names it is a new one. */
function renewLost(): void {
  const lost = new Set([...document.fonts].filter(({ status }) => status === 'error').map(({ unicodeRange }) => unicodeRange));
  if (!lost.size) return;
  for (const sheet of document.styleSheets) {
    rulesOf(sheet).forEach((rule, i) => {
      if (!(rule instanceof CSSFontFaceRule) || !lost.has(rule.style.getPropertyValue('unicode-range'))) return;
      sheet.deleteRule(i);
      sheet.insertRule(rule.cssText, i);
    });
  }
}
