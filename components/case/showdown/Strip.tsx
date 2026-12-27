'use client';

import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';

import { feedback, isReadToTheEnd, Paper, readOn, useStage, useTypewriter, useVoice } from '@/components/kit';
import { audio } from '@/lib/client/audio';
import { useSettings } from '@/lib/client/settings';
import type { VoiceClip } from '@/types/case';

import { useKeptInSight } from '../finale/useKeptInSight';

export interface StripHandle {
  /** Completes the sentence, scrolls on in a very long one, or goes on to the next. */
  next: () => void;
}

interface StripProps {
  text: string;
  /** Only as long as this is the last one. */
  voice?: VoiceClip;
  onRead: () => void;
  ref?: Ref<StripHandle>;
}

const LETTERS_PER_SOUND = 3;

/** One sentence of the rebuttal, slapped on the report. */
export function Strip({ text, voice, onRead, ref }: StripProps) {
  const { reducedMotion } = useStage();
  const textSpeed = useSettings(settings => settings.textSpeed);
  const strip = useRef<HTMLLIElement>(null);
  const heard = useVoice(voice);
  const { letters, at, complete, finish } = useTypewriter(text, {
    speed: reducedMotion ? 'instant' : textSpeed,
    fast: false,
    onType: count => { if (!heard && count % LETTERS_PER_SOUND === 1) audio.play('type'); },
  });
  useImperativeHandle(ref, () => ({
    next: () => {
      if (!complete) finish();
      else if (isReadToTheEnd(strip.current!)) onRead();
      else readOn(strip.current!);
    },
  }), [complete, onRead, finish]);
  useEffect(() => { feedback('present', 'warning'); }, []);
  useKeptInSight(Boolean(ref), () => strip.current!);
  return (
    <li ref={strip}>
      <Paper cut="strip" className="strip-paper">
        <span className="sr-only">{text}</span>
        <span aria-hidden>{letters.slice(0, at).join('')}<span className="invisible">{letters.slice(at).join('')}</span></span>
        {complete && ref && <i aria-hidden className="strip-next" />}
      </Paper>
    </li>
  );
}
