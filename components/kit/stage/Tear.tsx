'use client';

import { useEffect, useLayoutEffect, useRef, useState, type AnimationEvent, type CSSProperties, type RefObject, type TransitionEvent } from 'react';

import type { CardView, ImageAsset } from '@/types/case';

import { feedback } from '../feedback';
import { useStage } from '../Stage';
import { Stamp } from '../Stamp';
import { useTheme } from '../theme';
import { Art } from './Art';
import { Curtain } from './Curtain';
import { faceOf, strangerOf } from './figure';
import { Proof } from './Proof';
import './Tear.css';
import { TearPage } from './TearPage';
import { SCRAPS, useScene } from './tearScene';

interface TearProps {
  /** The words that were not true. */
  statement: string;
  /** What disproved them, and its picture. */
  card: CardView;
  asset?: ImageAsset;
  /** Whoever said them, caught out: `spriteFor(theme, sprites, 'shock')`. */
  sprite?: ImageAsset;
  /** Where they stand: shown soft behind the face. */
  backdrop?: ImageAsset;
  /** How many of their lies have been broken, this one included. */
  breaks?: number;
  /** Before and after. It can stay the same: there is a limit to it. */
  credibility?: { from: number; to: number };
  onDone: () => void;
}

/** Animations of .tear-clock in Tear.css, in the order they start. The times are kept there, next to all the others. */
const CUES = ['tear-cue-stamp', 'tear-cue-credit', 'tear-cue-over'];
const [STAMPED, CREDITED, OVER] = [1, 2, 3];

const FULL_CREDIT = 5;

/**
 * 拆穿: a card is slapped onto the page, the page tears through its own oath, and the face behind it shows. Plays on top
 * of the screen. A tap goes straight to the final picture, even one that comes before anything has begun; the next one
 * ends it: take it away in `onDone`. If its pictures do not arrive, or the player taps before they have, the page is
 * stamped without being torn.
 */
export function Tear({ statement, card, asset, sprite, backdrop, breaks, credibility, onDone }: TearProps) {
  const theme = useTheme();
  const { reducedMotion } = useStage();
  const root = useRef<HTMLDivElement>(null);
  const set = useRef<HTMLDivElement>(null);
  useFit(set);
  const scene = useScene(theme, sprite ?? strangerOf(theme), asset);
  const [entered, setEntered] = useState(reducedMotion);
  /** There was a tap before anything had begun. */
  const [hurried, setHurried] = useState(false);
  const [plain, setPlain] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [cue, setCue] = useState(0);
  const [leaving, setLeaving] = useState(false);

  // The page comes in alone, or it would not move smoothly. What is behind it is put there once it lies still. Once it
  // has been stamped without its pictures, it is too late for them.
  if (entered && !plain && (scene === 'lost' || (hurried && !scene))) setPlain(true);
  const shown = entered && !plain && scene !== 'lost' ? scene : undefined;
  const waiting = entered && !plain && !shown;
  const beat = plain || (playing && reducedMotion) ? OVER : cue;
  const over = beat >= OVER;

  useEffect(() => {
    if (!shown) return;
    // The second frame does not begin before everything in the first one has been drawn.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => setPlaying(true)); });
    return () => cancelAnimationFrame(frame);
  }, [shown]);

  useEffect(() => { if (playing && hurried) finishAll(root.current!); }, [playing, hurried]);

  const gained = credibility !== undefined && credibility.to > credibility.from;
  useEffect(() => {
    if (!plain) return;
    feedback('stamp', 'heavy');
    if (gained) feedback('lamp', 'success');
  }, [plain, gained]);

  function onAnimationStart({ animationName }: AnimationEvent) {
    if (animationName === 'tear-up') feedback('break', 'heavy');
    const now = CUES.indexOf(animationName) + 1;
    if (now === CREDITED && gained) feedback('lamp', 'success');
    if (now) setCue(before => Math.max(before, now));
  }

  function onAnimationEnd({ animationName }: AnimationEvent) {
    if (animationName === 'tear-enter') setEntered(true);
    if (animationName === 'tear-slap') feedback('present');
  }

  function onTransitionEnd({ target, currentTarget }: TransitionEvent) {
    if (leaving && target === currentTarget) onDone();
  }

  function onNext() {
    if (over) setLeaving(true);
    else if (playing) finishAll(root.current!);
    else setHurried(true);
  }

  const place = shown && {
    '--ratio': shown.person.w / shown.person.h, '--face-y': faceOf(shown.person), '--head-x': shown.headX,
  } as CSSProperties;
  const credit = credibility && (beat >= CREDITED ? credibility.to : credibility.from);
  return (
    <Curtain>
      <div
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-label="证词不实"
        className="tear"
        data-playing={playing || plain || undefined}
        data-plain={plain || undefined}
        data-over={over || undefined}
        data-leaving={leaving || undefined}
        onAnimationStart={onAnimationStart}
        onAnimationEnd={onAnimationEnd}
        onTransitionEnd={onTransitionEnd}
      >
        <div ref={set} aria-hidden className="tear-set">
          {shown && (
            <div className="tear-room" style={place}>
              {backdrop && <Art asset={backdrop} blur />}
              <i className="tear-dust" />
              {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed by the asset pipeline */}
              <img src={shown.person.src} alt="" decoding="sync" draggable={false} className="tear-figure" />
            </div>
          )}
          <TearPage statement={statement} breaks={breaks} torn={!!shown} whole={plain || beat < STAMPED} struck={plain} />
          {shown && SCRAPS.map(name => <i key={name} className="tear-scrap" style={{ backgroundImage: `url(/ui/${name}.webp)` }} />)}
          {(shown || plain) && <div className="tear-card"><div><Proof card={card} photo={shown?.photo} /></div></div>}
          {shown && beat < STAMPED && <i className="tear-flash" />}
          {/* Without pictures it is set in type: its own may be the one that is missing. */}
          {beat >= STAMPED && (plain ? <b className="tear-stamp tear-seal">不实</b> : <Stamp kind="untrue" animate className="tear-stamp" />)}
          {shown && <i className="tear-clock" />}
          {credit !== undefined && (
            <p className="tear-plate brass">
              信誉
              <span className="studs">{Array.from({ length: FULL_CREDIT }, (_, i) => <i key={i} className="stud" data-lit={i < credit || undefined} />)}</span>
            </p>
          )}
        </div>
        <p role="status" className="sr-only">{beat >= STAMPED && `「${statement}」不实。${credit === undefined ? '' : `信誉 ${credit}。`}`}</p>
        <button type="button" data-next className="tear-next" aria-label={over || waiting ? '继续' : '跳过'} onClick={onNext}>
          {(over || waiting) && <span>点按继续</span>}
        </button>
      </div>
    </Curtain>
  );
}

const SMALLEST_PX = 16;
/** Of the height of the screen. More, and there would not be much of a tear left. */
const MOST_GIVEN_WAY = 0.16;

/**
 * Sets the statement as large as it fits between the plate and the oath. If even the smallest type needs more room, the
 * rest of the page gives way by `--more`; what is still too long ends in an ellipsis.
 */
function useFit(set: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = set.current;
    if (!element) return;
    const sizes = new ResizeObserver(() => {
      const box = element.querySelector<HTMLElement>('.tear-lie')!, words = box.firstElementChild as HTMLElement;
      const change = (name: string, value: string | null) => element.style.setProperty(name, value);
      const missing = () => words.offsetHeight - box.offsetHeight;
      for (const name of ['--say', '--more', '--rows']) change(name, null);
      let size = parseFloat(getComputedStyle(words).fontSize);
      while (missing() > 0 && size > SMALLEST_PX) change('--say', `${--size}px`);
      if (missing() > 0) change('--more', `${Math.min(missing(), element.offsetHeight * MOST_GIVEN_WAY)}px`);
      if (missing() > 1) change('--rows', `${Math.floor(box.offsetHeight / parseFloat(getComputedStyle(words).lineHeight))}`);
    });
    sizes.observe(element);
    return () => sizes.disconnect();
  }, [set]);
}

/** Whatever has not started yet starts and ends at once, and with it everything that waits for a cue. */
function finishAll(element: HTMLElement): void {
  for (const animation of element.getAnimations({ subtree: true })) {
    if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish();
  }
}
