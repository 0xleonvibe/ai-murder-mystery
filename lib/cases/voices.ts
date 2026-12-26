// Recordings of the authored lines. The server adds them to what it sends anyway: a line nobody has heard yet cannot be
// asked for, and the name of a file says nothing about it.

import { createHash } from 'node:crypto';

import type { VoiceClip } from '@/types/case';

/** By `voiceKey`. Written by scripts/assets/voices/build-voices.mjs. */
export type Voices = Record<string, VoiceClip>;

/** The same words by the same person are recorded once, wherever they are said. */
export function voiceKey(speaker: string, text: string): string {
  return createHash('sha256').update(`${speaker}\n${text}`).digest('hex').slice(0, 16);
}

/**
 * A copy in which everything that has a `text` and was recorded has a `voice` as well: lines, beats of a cutscene, steps
 * of the reconstruction. What has no speaker is read by the narrator.
 */
export function voiced<T>(value: T, voices: Voices | null): T {
  if (!voices || typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) return value.map(item => voiced(item as unknown, voices)) as T;
  const copy: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) copy[key] = voiced(item as unknown, voices);
  if (typeof copy.text === 'string') {
    const voice = voices[voiceKey(typeof copy.speaker === 'string' ? copy.speaker : 'narrator', copy.text)];
    if (voice) copy.voice = voice;
  }
  return copy as T;
}
