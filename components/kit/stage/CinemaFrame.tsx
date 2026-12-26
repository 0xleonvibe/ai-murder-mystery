'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

import { audio } from '@/lib/client/audio';
import { useFontReady } from '@/lib/client/fonts';
import { usePress } from '@/lib/client/use-press';
import type { Emotion, ImageAsset, VoiceClip } from '@/types/case';

import { feedback } from '../feedback';
import { useTheme } from '../theme';
import { Tied } from '../Tied';
import { Art } from './Art';
import './CinemaFrame.css';
import { Curtain } from './Curtain';
import { spriteFor, type SpriteSet } from './figure';
import { Sprite } from './Sprite';
import { useVoice } from './useVoice';

export interface CinemaBeat {
  text: string;
  /** Name in front of the sentence. The narrator has none. */
  speaker?: string;
  /** Left out: the picture stays. null: black. */
  picture?: ImageAsset | null;
  /** Somebody standing in the picture. */
  figure?: { sprites?: SpriteSet; emotion?: Emotion };
  voice?: VoiceClip;
}

interface CinemaFrameProps {
  /** Name of the act, in large letters on black before the first picture. */
  title?: string;
  beats: CinemaBeat[];
  /** After the last beat, or skipped. */
  onDone: () => void;
}

const TITLE_MS = 2400;
const FAST_MS = 420;
const LEAVE_MS = 240;
/** Into black or into the next picture, as slowly as <Art> changes its own. */
const DISSOLVES = { initial: false, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.4, ease: 'linear' } } as const;

/**
 * A scene between two acts: a picture that drifts slowly, one sentence at a time in the black below it. The black is as
 * high as the longest sentence needs, so the picture keeps its size from the first to the last.
 */
export function CinemaFrame({ title = '', beats, onDone }: CinemaFrameProps) {
  const theme = useTheme();
  const fontReady = useFontReady(title);
  const [at, setAt] = useState(title ? -1 : 0);
  const [fast, setFast] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const beat = beats[at] as CinemaBeat | undefined;
  const picture = beats.slice(0, at + 1).findLast(({ picture }) => picture !== undefined)?.picture;

  const words = useRef<HTMLDivElement>(null);
  useFit(words);

  useVoice(fast || leaving ? undefined : beat?.voice);
  const nextVoice = beats[at + 1]?.voice;
  useEffect(() => audio.prepare(nextVoice), [nextVoice]);

  const next = useCallback(() => (at + 1 < beats.length ? setAt(at + 1) : setLeaving(true)), [at, beats.length]);
  const press = usePress({ onTap: next, onHoldStart: () => setFast(true), onHoldEnd: () => setFast(false) });

  useEffect(() => { if (title && fontReady) feedback('stage'); }, [title, fontReady]);
  useEffect(() => {
    const wait = fast ? FAST_MS : at < 0 && fontReady ? TITLE_MS : undefined;
    if (wait === undefined) return;
    const timer = setTimeout(next, wait);
    return () => clearTimeout(timer);
  }, [at, fast, fontReady, next]);

  const leave = useEffectEvent(onDone);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => leave(), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <Curtain>
      <section aria-label={title || '过场'} className="cinema" data-leaving={leaving || undefined} {...press}>
        <div className="cinema-picture">
          <AnimatePresence>
            {picture && <motion.div key="picture" {...DISSOLVES} className="cinema-drift"><Art asset={picture} /></motion.div>}
            {/* The key is the person: another face of the same one is the business of <Sprite>. */}
            {beat?.figure && (
              <motion.div key={spriteFor(theme, beat.figure.sprites).src} {...DISSOLVES} className="absolute inset-0">
                <Sprite {...beat.figure} speaking={!!beat.speaker} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="cinema-bar cinema-top">
          <button type="button" className="cinema-skip" onClick={event => { event.stopPropagation(); setLeaving(true); }}>跳过</button>
        </div>
        <div ref={words} aria-hidden className="cinema-bar cinema-bottom">
          {beats.map(({ speaker, text }, i) => (
            <p key={i} className="cinema-text" data-now={i === at || undefined}>{speaker && <b>{speaker}</b>}<Tied text={text} /></p>
          ))}
        </div>
        <p aria-live="polite" className="sr-only">{beat?.speaker && `${beat.speaker}：`}{beat?.text}</p>
        <button type="button" data-next className="cinema-next" aria-label="下一句"><i /></button>
        {title && (
          <h1 className="cinema-title" data-over={at >= 0 || undefined} style={{ '--letters': [...title].length } as CSSProperties}>
            {fontReady && <span className="woodtype">{title}</span>}
          </h1>
        )}
      </section>
    </Curtain>
  );
}

/** Of the height of the screen: with less there would be no picture left to look at. */
const LEAST_PICTURE = 0.22;
/** From one size of type to the next smaller one. CinemaFrame.css knows the smallest. */
const SMALLER = 0.87;
const MOST_STEPS = 4;

/** A sentence that would leave too little of the picture is set in smaller type. */
function useFit(words: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const bar = words.current, screen = bar?.parentElement;
    if (!bar || !screen) return;
    const sizes = new ResizeObserver(() => {
      const { paddingTop, paddingBottom } = getComputedStyle(bar), above = screen.querySelector<HTMLElement>('.cinema-top')!;
      const room = screen.clientHeight * (1 - LEAST_PICTURE) - above.offsetHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
      for (const sentence of bar.children as HTMLCollectionOf<HTMLElement>) {
        sentence.style.removeProperty('--smaller');
        for (let step = 1; sentence.offsetHeight > room && step <= MOST_STEPS; step++) sentence.style.setProperty('--smaller', `${SMALLER ** step}`);
      }
    });
    sizes.observe(screen);
    return () => sizes.disconnect();
  }, [words]);
}
