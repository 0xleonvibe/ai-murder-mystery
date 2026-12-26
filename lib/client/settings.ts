'use client';

import { create } from 'zustand';

import { readStored, writeStored } from './storage.ts';

export interface Settings {
  /** 0–1. */
  music: number;
  /** 0–1. Effects and ambience. */
  sfx: number;
  /** 0–1. */
  voice: number;
  textSpeed: 'slow' | 'normal' | 'fast' | 'instant';
  /** Also on the root element as `--fs`. */
  fontScale: 0.9 | 1 | 1.15 | 1.3;
  /** Follows the system until the player decides otherwise. */
  reduceMotion: boolean;
  /** Suspicious spots stay visible instead of glinting now and then. */
  showHotspots: boolean;
  /** One-time remarks of the assistant. */
  tips: boolean;
  haptics: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  music: 0.7, sfx: 0.9, voice: 1, textSpeed: 'normal', fontScale: 1, reduceMotion: false, showHotspots: false, tips: true, haptics: true,
};

const STORAGE_KEY = 'mm:settings';

const isLevel = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 1;
const isSwitch = (value: unknown) => typeof value === 'boolean';
const oneOf = (...allowed: unknown[]) => (value: unknown) => allowed.includes(value);

const VALID: Record<keyof Settings, (value: unknown) => boolean> = {
  music: isLevel,
  sfx: isLevel,
  voice: isLevel,
  textSpeed: oneOf('slow', 'normal', 'fast', 'instant'),
  fontScale: oneOf(0.9, 1, 1.15, 1.3),
  reduceMotion: isSwitch,
  showHotspots: isSwitch,
  tips: isSwitch,
  haptics: isSwitch,
};

/** A stored value that makes no sense is dropped on its own; the others stay. */
function readChoices(): Partial<Settings> {
  const saved = Object(readStored(STORAGE_KEY)) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(VALID).filter(([key, valid]) => valid(saved[key])).map(([key]) => [key, saved[key]]));
}

/** What the player changed. Only this is stored, so that everything else can follow the system and later defaults. */
let choices: Partial<Settings> = {};

/** The server and the first client render see DEFAULT_SETTINGS; the stored ones follow right after hydration. */
export const useSettings = create<Settings & { set: (patch: Partial<Settings>) => void }>(() => ({
  ...DEFAULT_SETTINGS,
  set: patch => {
    choices = { ...choices, ...patch };
    writeStored(STORAGE_KEY, choices);
    useSettings.setState(patch);
  },
}));

export function getSettings(): Settings {
  return useSettings.getState();
}

if (typeof window !== 'undefined') {
  choices = readChoices();
  const prefersLess = window.matchMedia('(prefers-reduced-motion: reduce)');
  const apply = () => useSettings.setState({ reduceMotion: prefersLess.matches, ...choices });
  prefersLess.addEventListener('change', apply);
  apply();
}
