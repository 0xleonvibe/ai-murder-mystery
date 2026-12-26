'use client';

import { motion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';

import { useStage } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import brand from '@/data/assets/brand.json';
import { BRAND } from '@/lib/brand';
import { audio } from '@/lib/client/audio';
import { enterFullscreen } from '@/lib/client/device';
import { DOUBLE_TAP_MS } from '@/lib/client/double-tap';
import { haptic } from '@/lib/client/haptics';
import { usePreload } from '@/lib/client/preload';
import { cn } from '@/lib/utils';

import './title.css';

/**
 * The same desk, painted once for each way of holding the screen, with the lamp out and with the lamp lit. Fractions of
 * the painting: the tip of the wick, how high the flame stands on it, the middle of the pile of books, and the middle
 * of what a narrow screen shows.
 */
const DESKS = {
  wide: { ...brand.cover.wide, wick: 0.424, flameHeight: 0.082, books: [0.615, 0.44], focus: 0.52 },
  tall: { ...brand.cover.tall, wick: 0.478, flameHeight: 0.094, books: [0.185, 0.56], focus: 0.49 },
};

/** How long the light is enjoyed before the camera moves, and how long it moves before the books take over. */
const LIGHT_MS = 1700, PUSH_MS = 520;

/** Whoever has tapped anywhere in this visit can hear the game already. Nobody lights the lamp twice. */
export function lampIsLit(): boolean {
  return navigator.userActivation?.hasBeenActive ?? false;
}

/**
 * 点灯: the first screen of a visit, and the tap that lets the page make sound. Calls `onArrive` when the books fill the
 * picture. Taken away then, it fades out by itself inside an <AnimatePresence>.
 */
export function Title({ onArrive }: { onArrive: () => void }) {
  const { layout, reducedMotion } = useStage();
  const desk = DESKS[layout === 'tall' ? 'tall' : 'wide'];
  const ready = usePreload([desk.dark.src, desk.lit.src]);
  const [struck, setStruck] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const struckAt = useRef(0);
  const lit = struck && ready;

  useEffect(() => {
    if (!lit) return;
    const timer = setTimeout(leaving ? onArrive : () => setLeaving(true), leaving ? PUSH_MS : LIGHT_MS);
    return () => clearTimeout(timer);
  }, [lit, leaving, onArrive]);

  const strike = ({ timeStamp }: MouseEvent) => {
    if (struck) {
      // Whoever has seen enough goes on at once.
      if (lit && timeStamp - struckAt.current > DOUBLE_TAP_MS) setLeaving(true);
      return;
    }
    struckAt.current = timeStamp;
    audio.unlock();
    enterFullscreen();
    audio.play('lamp');
    haptic('tap');
    if (reducedMotion) onArrive();
    else setStruck(true);
  };

  const place = {
    '--ratio': desk.lit.w / desk.lit.h, '--focus': desk.focus, '--book-x': desk.books[0], '--book-y': desk.books[1],
    '--flame-x': desk.flame.x / 100, '--wick': `${desk.wick * 100}%`, '--flame-h': `${desk.flameHeight * 100}%`,
    '--logo': `url(${brand.logo.h.src})`,
  } as CSSProperties;

  return (
    <motion.div
      className={cn('title', struck && 'title-struck', lit && 'title-lit', leaving && 'title-leaving')}
      style={place}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.42, ease: 'linear' }}
    >
      <div className="title-desk" data-ready={ready || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed by the asset pipeline */}
        <img src={desk.dark.src} alt="" draggable={false} />
        {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
        <img className="title-light" src={desk.lit.src} alt="" draggable={false} />
        <i className="title-ember" />
        <i className="title-flame"><i /></i>
      </div>
      <h1 aria-label={BRAND.name} className="title-logo"><i /></h1>
      <p aria-hidden className="title-hint">点灯</p>
      <p className="title-origin"><Phrases text={BRAND.origin} /></p>
      <button type="button" aria-label="点灯" className="absolute inset-0" onClick={strike} />
    </motion.div>
  );
}
