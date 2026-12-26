'use client';

import { motion } from 'motion/react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { Lamp } from '@/components/kit';
import brand from '@/data/assets/brand.json';
import { BRAND } from '@/lib/brand';
import { useFontReady } from '@/lib/client/fonts';
import { useNav } from '@/lib/client/nav';
import { useSettings } from '@/lib/client/settings';
import type { CaseView, ThemeKey } from '@/types/case';

import './Opening.css';
import { useFirstPictures } from './useFirstPictures';
import { wordsOf } from './viewWords';

interface OpeningProps {
  theme: ThemeKey;
  /** null until the server has answered. */
  view: CaseView | null;
  onReady: () => void;
}

/** How long the lamp is at full light before the room appears. */
const LIGHT_MS = 480;
/** The lamp goes out first: a cutscene begins with a title in the same place. */
const LAMP_OUT = { opacity: 0, transition: { duration: 0.16 } }, ROOM_IN = { opacity: 0, transition: { duration: 0.34, delay: 0.14 } };
/** On a bad line the room can be used long before the last picture is there. */
const PATIENCE_MS = 6000;

/**
 * Before the first screen: a lamp that gets brighter while the words, the typeface and the first pictures arrive. It is
 * part of the page the server sends, and burns before any script has been loaded. That is why it lies next to the
 * <Stage> and not in it, which waits until it knows its size.
 */
export function Opening({ theme, view, onReady }: OpeningProps) {
  const nav = useNav();
  const reducedMotion = useSettings(settings => settings.reduceMotion);
  const light = useRef<HTMLDivElement>(null);
  const typeReady = useFontReady(view ? wordsOf(view) : '');
  const picturesReady = useFirstPictures(view, nav);
  const answered = view !== null;
  const [waited, setWaited] = useState(false);
  const ready = answered && ((typeReady && picturesReady) || waited);

  useEffect(() => {
    if (!answered) return;
    const timer = setTimeout(() => setWaited(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [answered]);

  const open = useEffectEvent(onReady);
  useEffect(() => {
    if (!ready) return;
    const seen = Number(getComputedStyle(light.current!).opacity) > 0;
    const timer = setTimeout(() => open(), seen ? LIGHT_MS : 0);
    return () => clearTimeout(timer);
  }, [ready]);

  return (
    <motion.div
      role="status"
      aria-label="正在打开"
      className="stage opening"
      data-theme={theme}
      data-motion={reducedMotion ? 'reduced' : 'full'}
      exit={reducedMotion ? { opacity: 0, transition: { duration: 0 } } : ROOM_IN}
    >
      <motion.div ref={light} className="opening-light" exit={LAMP_OUT}>
        <Lamp scenic size="min(212px, 40vh)" level={ready ? 3 : answered ? 2 : 1} />
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed by the asset pipeline */}
        <img src={brand.logo.h.src} alt={BRAND.name} width={brand.logo.h.w} height={brand.logo.h.h} />
      </motion.div>
    </motion.div>
  );
}
