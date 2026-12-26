'use client';

import { useEffect, useEffectEvent } from 'react';

import { audio } from '@/lib/client/audio';
import { useSettings } from '@/lib/client/settings';
import type { VoiceClip } from '@/types/case';

/** Speaks a line for as long as it is on the screen. Tells whether it is heard, because a voice needs no other sound. */
export function useVoice(clip: VoiceClip | undefined): boolean {
  const heard = useSettings(settings => settings.voice > 0) && clip !== undefined;
  const src = clip?.src;
  const speak = useEffectEvent(() => audio.speak(clip!));
  useEffect(() => (heard && src ? speak() : undefined), [heard, src]);
  return heard;
}
