'use client';

// One AudioContext for the whole visit. Screens only say what should be heard. This file loads it, crossfades to it and
// keeps it going: from the first tap the browser accepts, through phone calls and lock screens, to a context that broke.
// Everything that fails here ends in silence, never in an exception.

import type { AmbienceKey, AudioAsset, MusicCue, ThemeKey, VoiceClip } from '@/types/case';

import library from '../../data/assets/audio.json';
import { onReconnect } from './reconnect.ts';
import { getSettings, useSettings } from './settings.ts';

export type SfxName =
  | 'tap' | 'confirm' | 'back' | 'page' | 'open' | 'close' | 'type' | 'discover' | 'evidence' | 'examine' | 'locked' | 'unlock'
  | 'record' | 'present' | 'break' | 'miss' | 'lamp' | 'link' | 'solve' | 'stamp' | 'round' | 'stage' | 'win' | 'fail';

type Tracks = Partial<Record<MusicCue, AudioAsset>>;
type Bus = 'music' | 'ambience' | 'sfx' | 'voice';

const ASSETS = library as unknown as {
  music: Record<ThemeKey, Tracks>;
  ambience: Record<AmbienceKey, AudioAsset>;
  sfx: Record<SfxName, AudioAsset>;
};

const MUSIC_FADE_S = 3;
const AMBIENCE_FADE_S = 2;
/** The same effect twice within this time is one event reported by two components. */
const SFX_GAP_MS = 60;
/** An effect that could not start by now has lost its occasion. */
const SFX_LATE_MS = 300;
/** What is left of music and ambience while somebody speaks. */
const BEHIND_VOICE = 0.45;
/** A line that could not start by now is read already. */
const VOICE_LATE_MS = 2500;
/** Decoded lines that are kept, a megabyte for every ten seconds. */
const LINES_KEPT = 8;
/** Until a piece that did not arrive is asked for again. Twice as long after every further failure. */
const RETRY_MS = 3000;

/** A slider feels even when the gain grows with the square of its position. */
function volume(bus: Bus): number {
  const { music, sfx, voice } = getSettings();
  return { music, ambience: sfx, sfx, voice }[bus] ** 2;
}

// ───────────────────────── output: everything bound to one context ─────────────────────────

interface Output {
  context: AudioContext;
  buses: Record<Bus, GainNode>;
  /** Between music and ambience and the loudspeaker: steps back while somebody speaks. */
  background: GainNode;
  /** Decodes at the rate of `context`, but unlike it cannot be suspended, interrupted or closed. */
  decoder: OfflineAudioContext;
}

/** Undefined until the first gesture. */
let output: Output | undefined;
/** What the clock of the context said when it was asked to run and did not. Still the same at the next gesture = broken. */
let stoodStillAt: number | undefined;

function createOutput(): Output {
  const context = new AudioContext();
  const background = new GainNode(context);
  background.connect(context.destination);
  const createBus = (bus: Bus) => {
    const node = new GainNode(context, { gain: volume(bus) });
    node.connect(bus === 'music' || bus === 'ambience' ? background : context.destination);
    return node;
  };
  return {
    context,
    buses: { music: createBus('music'), ambience: createBus('ambience'), sfx: createBus('sfx'), voice: createBus('voice') },
    background,
    decoder: new OfflineAudioContext(1, 1, context.sampleRate),
  };
}

async function load({ decoder }: Output, asset: AudioAsset, signal?: AbortSignal, priority: RequestPriority = 'low'): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(asset.src, { signal, priority });
    return response.ok ? await decoder.decodeAudioData(await response.arrayBuffer()) : null;
  } catch {
    return null; // aborted, offline or undecodable
  }
}

/** A connection can hang for minutes before the browser gives it up. After this time the next sound does not wait for it. */
const TURN_MS = 20_000;

/**
 * Sounds that are not needed this very moment are fetched one after the other. A browser opens only six connections to
 * a server, and on a slow line the pictures and what the player does would have to wait for a free one.
 */
let line = Promise.resolve();
function inTurn<T>(fetchSound: () => Promise<T>): Promise<T> {
  const turn = line.then(fetchSound);
  line = line.then(() => new Promise(resolve => {
    void turn.then(() => resolve());
    setTimeout(resolve, TURN_MS);
  }));
  return turn;
}

interface Sound {
  asset: AudioAsset;
  buffer: AudioBuffer;
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** Context time at which second 0 of the file would have been heard. */
  origin: number;
}

function startSound({ context, buses }: Output, bus: Bus, asset: AudioAsset, buffer: AudioBuffer, from: number, fadeIn: number): Sound {
  const level = 10 ** ((asset.gainDb ?? 0) / 20);
  const gain = new GainNode(context, { gain: fadeIn ? 0 : level });
  if (fadeIn) gain.gain.setTargetAtTime(level, context.currentTime, fadeIn / 6);
  const source = new AudioBufferSourceNode(context, { buffer });
  if (asset.loop) {
    // Whole frames only: a fraction would add up with every pass and be interpolated, which dulls the sound.
    const [start, end] = asset.loop.map(seconds => Math.round(seconds * buffer.sampleRate) / buffer.sampleRate);
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = end;
  }
  source.connect(gain).connect(buses[bus]);
  source.addEventListener('ended', () => gain.disconnect());
  source.start(0, from);
  return { asset, buffer, source, gain, origin: context.currentTime - from };
}

/** Approaches silence from wherever a previous fade has got to, so it can interrupt one without a click. */
function fadeOut({ source, gain }: Sound, seconds: number): void {
  const now = gain.context.currentTime;
  gain.gain.setTargetAtTime(0, now, seconds / 6);
  source.stop(now + seconds);
}

function positionOf({ asset, gain, origin }: Sound): number {
  const position = gain.context.currentTime - origin;
  if (!asset.loop || position < asset.loop[1]) return position;
  const [start, end] = asset.loop;
  return start + ((position - start) % (end - start));
}

// ───────────────────────── layers: music and ambience ─────────────────────────

/** Plays one piece at a time and always heads for the one that was asked for last. */
function createLayer(bus: 'music' | 'ambience', fade: number) {
  let wanted: AudioAsset | null = null;
  /** The piece started last. Stays set when a piece without a loop has ended, so that it does not begin again. */
  let current: AudioAsset | null = null;
  let sound: Sound | null = null;
  let leaving: Sound | null = null;
  let download: AbortController | undefined;
  let settling = false;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;

  /** Muted layers go on with what they have, unheard, but fetch nothing new. */
  const target = () => (volume(bus) > 0 || wanted?.src === current?.src ? wanted : null);

  function enter(to: Output, asset: AudioAsset, buffer: AudioBuffer, from: number, fadeIn: number): void {
    const entering = startSound(to, bus, asset, buffer, from, fadeIn);
    // Lets go of the decoded piece, up to 45 MB.
    entering.source.addEventListener('ended', () => {
      if (sound === entering) sound = null;
      if (leaving === entering) leaving = null;
    });
    sound = entering;
    current = asset;
  }

  function leave(): void {
    if (sound) {
      fadeOut(sound, fade);
      leaving = sound;
    }
    sound = null;
    current = null;
  }

  async function settle(): Promise<void> {
    if (settling) return;
    settling = true;
    clearTimeout(retry);
    while (output && target()?.src !== current?.src) {
      const next = target();
      if (!next) {
        leave();
        break;
      }
      if (leaving) fadeOut(leaving, 0.1); // never three decoded pieces at a time
      const { signal } = download = new AbortController();
      const to = output;
      const buffer = await inTurn(() => load(to, next, signal));
      if (signal.aborted || target()?.src !== next.src) continue;
      leave();
      if (!buffer) {
        retry = setTimeout(settle, RETRY_MS * 2 ** failures);
        failures += 1;
        break;
      }
      failures = 0;
      enter(output, next, buffer, next.loop?.[0] ?? 0, next.loop ? fade : 0);
    }
    settling = false;
  }

  return {
    settle,
    want(asset: AudioAsset | null): void {
      // Somebody who asks again for what has not arrived does not have to wait for the next try.
      if (asset?.src === wanted?.src && !failures) return;
      wanted = asset;
      failures = 0;
      download?.abort();
      if (!target()) leave();
      void settle();
    },
    /** Goes on in a new context where the old one fell silent. */
    move(to: Output): void {
      leaving = null;
      if (sound) enter(to, sound.asset, sound.buffer, positionOf(sound), 0.3);
    },
  };
}

const music = createLayer('music', MUSIC_FADE_S);
const ambience = createLayer('ambience', AMBIENCE_FADE_S);
const settleLayers = () => [music, ambience].forEach(layer => void layer.settle());

// ───────────────────────── effects ─────────────────────────

/** Two dozen clips, 30 seconds altogether: small enough to keep. */
const effects = new Map<SfxName, Promise<AudioBuffer | null>>();
const playedAt = new Map<SfxName, number>();

function loadEffect(from: Output, name: SfxName): Promise<AudioBuffer | null> {
  const known = effects.get(name);
  if (known) return known;
  const loading = load(from, ASSETS.sfx[name]).then(buffer => {
    if (!buffer) effects.delete(name);
    return buffer;
  });
  effects.set(name, loading);
  return loading;
}

/** They join the line one by one, so that a new piece of music never has more than one of them in front of it. */
async function loadAllEffects(from: Output): Promise<void> {
  for (const name of Object.keys(ASSETS.sfx) as SfxName[]) {
    void inTurn(() => loadEffect(from, name));
    await line;
  }
}

async function playEffect(to: Output, name: SfxName): Promise<void> {
  const asked = performance.now();
  if (asked - (playedAt.get(name) ?? -Infinity) < SFX_GAP_MS) return;
  playedAt.set(name, asked);
  const [buffer] = await Promise.all([loadEffect(to, name), to.context.resume()]);
  if (buffer && performance.now() - asked < SFX_LATE_MS) startSound(to, 'sfx', ASSETS.sfx[name], buffer, 0, 0);
}

// ───────────────────────── voices ─────────────────────────

const readings = new Map<string, Promise<AudioBuffer | null>>();
/** The line that is heard now. */
let speaking: Sound | null = null;

/** Outside the line of the other sounds: a few kilobytes, and somebody is about to read along. */
function loadReading(from: Output, clip: VoiceClip): Promise<AudioBuffer | null> {
  const reading = readings.get(clip.src) ?? load(from, clip, undefined, 'high');
  // Back to the end of the queue: what was asked for longest ago goes first.
  readings.delete(clip.src);
  readings.set(clip.src, reading);
  if (readings.size > LINES_KEPT) readings.delete(readings.keys().next().value!);
  void reading.then(buffer => { if (!buffer) readings.delete(clip.src); });
  return reading;
}

async function speak(to: Output, clip: VoiceClip, stop: AbortSignal): Promise<void> {
  const asked = performance.now();
  const [buffer] = await Promise.all([loadReading(to, clip), to.context.resume()]);
  if (!buffer || stop.aborted || document.hidden || performance.now() - asked > VOICE_LATE_MS) return;
  if (speaking) fadeOut(speaking, 0.12);
  const sound = speaking = startSound(to, 'voice', clip, buffer, 0, 0);
  to.background.gain.setTargetAtTime(BEHIND_VOICE, to.context.currentTime, 0.12);
  sound.source.addEventListener('ended', () => {
    if (speaking !== sound) return;
    speaking = null;
    to.background.gain.setTargetAtTime(1, to.context.currentTime, 0.4);
  });
  stop.addEventListener('abort', () => { if (speaking === sound) fadeOut(sound, 0.12); });
}

// ───────────────────────── keeping it alive ─────────────────────────

/** Asks the context to run and checks that its clock moves: after a lock screen it may only claim to (WebKit 263627). */
function wake({ context }: Output): void {
  context.resume().catch(() => undefined);
  const before = context.currentTime;
  setTimeout(() => {
    if (output?.context === context && !document.hidden && context.currentTime === before) stoodStillAt = before;
  }, 500);
}

/** Runs on every gesture. Creates the context, checks it, or replaces one that no longer comes back by itself. */
function unlock(): void {
  if (output && output.context.currentTime !== stoodStillAt) {
    wake(output);
    return;
  }
  if (typeof AudioContext === 'undefined') return; // iOS Lockdown Mode
  const broken = output;
  const fresh = createOutput();
  output = fresh;
  stoodStillAt = undefined;
  music.move(fresh);
  ambience.move(fresh);
  settleLayers();
  broken?.context.close().catch(() => undefined);
  // Interruptions such as phone calls come and go without hiding the page.
  fresh.context.addEventListener('statechange', () => { if (output === fresh && !document.hidden) wake(fresh); });
  wake(fresh);
  void loadAllEffects(fresh);
}

/**
 * 'playback' is heard in spite of the iPad's silent switch, but pauses whatever the player was listening to. So it is
 * claimed only while the game makes any sound (WebKit 237322).
 */
function claimAudioSession(): void {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = volume('music') + volume('sfx') + volume('voice') > 0 ? 'playback' : 'ambient';
}

function applyVolume(): void {
  claimAudioSession();
  if (!output) return;
  for (const bus of ['music', 'ambience', 'sfx', 'voice'] as const) {
    output.buses[bus].gain.setTargetAtTime(volume(bus), output.context.currentTime, 0.04);
  }
  settleLayers();
}

/** Started once by <DeviceRoot>. */
export function startAudio(): () => void {
  claimAudioSession();
  const listening = new AbortController();
  const { signal } = listening;
  // Not pointerdown: on touch screens only lifting the finger counts as permission to make a sound.
  for (const gesture of ['click', 'pointerup', 'keydown']) window.addEventListener(gesture, unlock, { capture: true, signal });
  document.addEventListener('visibilitychange', () => {
    if (!output) return;
    if (document.hidden) output.context.suspend().catch(() => undefined);
    else wake(output);
  }, { signal });
  signal.addEventListener('abort', onReconnect(settleLayers));
  const unsubscribe = useSettings.subscribe(applyVolume);
  return () => {
    listening.abort();
    unsubscribe();
  };
}

// ───────────────────────── public surface ─────────────────────────

/** The music written for a theme. */
export function themeMusic(theme: ThemeKey): Tracks {
  return ASSETS.music[theme];
}

/** Safe to call at any time, also before the first tap: music and ambience are remembered, effects are not. */
export const audio = {
  /** Call it in the click handler of「点灯」. Every later tap does the same by itself. */
  unlock,

  play(name: SfxName): void {
    if (output && !document.hidden && volume('sfx') > 0) playEffect(output, name).catch(() => undefined);
  },

  /**
   * Crossfades to the cue; null, or a cue the set does not have, fades out. Asking for what is already playing changes
   * nothing, so it can simply follow the state of a screen. `tracks` = themeMusic(theme).
   */
  music(tracks: Tracks | null, cue: MusicCue | null): void {
    music.want((cue && tracks?.[cue]) || null);
  },

  ambience(key: AmbienceKey | null): void {
    ambience.want(key && ASSETS.ambience[key]);
  },

  /** Speaks a line and interrupts the one before. Call what it returns when the line leaves the screen. */
  speak(clip: VoiceClip): () => void {
    const stop = new AbortController();
    if (output && volume('voice') > 0) speak(output, clip, stop.signal).catch(() => undefined);
    return () => stop.abort();
  },

  /** Fetches a line that comes next, so that it begins with its text. */
  prepare(clip: VoiceClip | undefined): void {
    if (clip && output && volume('voice') > 0) void loadReading(output, clip);
  },
};
