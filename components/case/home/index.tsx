'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';

import { Stage, Toast } from '@/components/kit';
import { takeInHand, useInHand } from '@/components/shared/in-hand';
import { SettingsLayer } from '@/components/shared/settings';
import brand from '@/data/assets/brand.json';
import { audio, themeMusic } from '@/lib/client/audio';
import { useNotice } from '@/lib/client/feed';
import { useNav } from '@/lib/client/nav';
import type { CaseCard, ThemeKey } from '@/types/case';

import { lampIsLit, Title } from '../title';
import { BareDesk } from './BareDesk';
import { Bookshelf } from './Bookshelf';
import { CaseBook } from './CaseBook';
import { useCatalogue, useFreshCatalogue } from './catalogue';
import './home.css';
import { InstallHint, Keys } from './Keys';
import { RoomLock } from './RoomLock';

/** What lies open is part of the address, as in the rooms: the back key closes the book before it leaves the page. */
const BOOK = 'case:';
const DESK = { '--desk': `url(${brand.cover.wide.lit.sm})` } as CSSProperties;

/** The front page: the lamp, the shelf with the cases, and the book that is taken from it. */
export function Home() {
  const { cases } = useCatalogue();
  const { id: inHand } = useInHand();
  const { layers } = useNav();
  const open = layers.find(layer => layer.startsWith(BOOK))?.slice(BOOK.length);
  useFreshCatalogue();
  // A link may lead straight to a book.
  useEffect(() => { if (open) takeInHand(open); }, [open]);
  const at = Math.max(0, cases?.findIndex(card => card.id === (open ?? inHand)) ?? 0);
  const theme = cases?.[at]?.theme ?? 'tutorial';
  return <Stage theme={theme}><Front cases={cases} at={at} theme={theme} opened={open === cases?.[at]?.id} /></Stage>;
}

interface FrontProps {
  cases: CaseCard[] | null;
  /** Index of the volume in hand, and whether it is open. */
  at: number;
  opened: boolean;
  theme: ThemeKey;
}

function Front({ cases, at, opened, theme }: FrontProps) {
  const problem = useCatalogue(({ problem }) => problem);
  const { openLayer, closeLayer } = useNav();
  const { notice, onDone } = useNotice();
  const home = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(lampIsLit);
  const enter = useCallback(() => setLit(true), []);
  const book = lit && opened ? cases?.[at] : undefined;
  // Whatever had the focus is gone together with the title or the book.
  const focusShelf = () => home.current?.querySelector<HTMLElement>('.shelf')?.focus({ preventScroll: true });

  useEffect(() => audio.music(themeMusic(theme), 'title'), [theme]);
  useEffect(() => audio.ambience(null), []);

  return (
    <>
      <motion.div
        ref={home}
        className="home"
        style={DESK}
        data-alone={cases?.length === 1 || undefined}
        inert={!lit || book !== undefined}
        initial={false}
        animate={{ scale: lit ? 1 : 0.8 }}
        transition={{ duration: 0.75, ease: [0.16, 0.84, 0.28, 1] }}
      >
        {cases?.length
          ? <Bookshelf cases={cases} at={at} shown={lit} onOpen={() => openLayer(BOOK + cases[at].id)} />
          : <BareDesk problem={problem} empty={cases !== null} />}
        {lit && <Keys onSettings={() => openLayer('settings')} />}
        {lit && <InstallHint />}
        {lit && <RoomLock />}
      </motion.div>
      <AnimatePresence onExitComplete={focusShelf}>
        {book && <CaseBook key={book.id} card={book} onClose={() => closeLayer(BOOK + book.id)} />}
      </AnimatePresence>
      <Toast notice={notice} onDone={onDone} />
      <AnimatePresence onExitComplete={focusShelf}>{!lit && <Title key="title" onArrive={enter} />}</AnimatePresence>
      <SettingsLayer />
    </>
  );
}
