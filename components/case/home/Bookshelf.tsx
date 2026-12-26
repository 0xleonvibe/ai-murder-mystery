'use client';

import { AnimatePresence, motion } from 'motion/react';
import type { KeyboardEvent, ReactNode } from 'react';

import { InkButton, Paper, Rule, ScrollFade, Shelf, Slip, Stamp, TextButton, useStage } from '@/components/kit';
import { takeInHand } from '@/components/shared/in-hand';
import brand from '@/data/assets/brand.json';
import { useFontReady } from '@/lib/client/fonts';
import { usePreload } from '@/lib/client/preload';
import { usePress } from '@/lib/client/use-press';
import type { CaseCard, SeatedGame } from '@/types/case';

import { Blurb } from './Blurb';
import { Facts } from './Facts';
import { unfinishedOf, wayInto } from './played';
import { useWayInto } from './useWayInto';
import { Waiting } from './Waiting';
import { When } from './When';

interface BookshelfProps {
  cases: CaseCard[];
  /** Index of the volume in hand. */
  at: number;
  /** The papers lie outside of the picture until this is true. */
  shown: boolean;
  onOpen: () => void;
}

/**
 * 案卷架: the volumes, and on top of them what is pasted and laid on the one in hand. At the end lie the loose sheets,
 * which cannot be opened: each leads straight back into its game.
 */
export function Bookshelf({ cases, at, shown, onOpen }: BookshelfProps) {
  const card = cases[at];
  const { layout } = useStage();
  /** What a script lies on that has come without a painting. */
  const desk = brand.cover[layout === 'tall' ? 'tall' : 'wide'].lit;
  const { leaving, enter } = useWayInto();
  const [latest] = card.games ?? [];
  const take = () => (card.loose && latest ? enter(latest) : onOpen());
  const titled = useFontReady(card.title);
  // One of the neighbours can be turned to at any time, and the book be opened with everybody's photograph in it.
  const ahead = [...cases.slice(Math.max(0, at - 1), at + 2).map(({ keyart }) => keyart?.src), ...card.suspects.map(({ portrait }) => portrait?.sm)];
  usePreload(ahead.filter(url => url !== undefined));

  const isNeighbour = (target: EventTarget) => (target as Element).closest('button') !== null;
  const press = usePress({ onTap: event => { if (!isNeighbour(event.target)) take(); } });
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && !isNeighbour(event.target)) take();
  };

  return (
    <>
      <div onPointerDown={press.onPointerDown} onClick={press.onClick} onKeyDown={onKeyDown}>
        <Shelf
          volumes={cases.map(({ id, theme, title, keyart, loose, bestRank }) => ({ id, theme, title, art: loose ? desk : keyart, rank: bestRank }))}
          current={at}
          onTurn={index => takeInHand(cases[index].id)}
        />
      </div>
      <AnimatePresence>
        {shown && titled && (
          <Piece key={`slip ${card.id}`} from="above" className="home-slip">
            <Slip title={card.title} sub={card.subtitle} vertical size="large" level={1} className="home-title" />
          </Piece>
        )}
        {shown && card.bestRank && (
          <Piece key={`verdict ${card.id}`} from="above" className="home-verdict">
            <Paper cut="chit" className="home-verdict-chit"><Stamp kind="closed" /><Stamp kind={`rank-${card.bestRank}`} /></Paper>
          </Piece>
        )}
        {shown && (
          <Piece key={`note ${card.id}`} from="below" className="home-note"><Note card={card} leaving={leaving} onOpen={onOpen} onEnter={enter} /></Piece>
        )}
      </AnimatePresence>
    </>
  );
}

/** Slides over the volume from its edge of the screen, and away when another volume is taken. */
function Piece({ from, className, children }: { from: 'above' | 'below'; className: string; children: ReactNode }) {
  const { layout } = useStage();
  const away = {
    transform: from === 'above' ? 'translate(0%, -104%)' : layout === 'tall' ? 'translate(0%, 104%)' : 'translate(60%, 0%)',
    opacity: from === 'above' ? 1 : 0,
  };
  return (
    <motion.div
      className={className}
      initial={away}
      animate={{ transform: 'translate(0%, 0%)', opacity: 1 }}
      exit={{ ...away, transition: { duration: 0.2, ease: [0.6, 0, 0.9, 0.5] } }}
      transition={{ duration: 0.52, delay: 0.08, ease: [0.16, 0.84, 0.28, 1] }}
    >
      {children}
    </motion.div>
  );
}

interface NoteProps {
  card: CaseCard;
  /** On the way into a game. */
  leaving: boolean;
  onOpen: () => void;
  onEnter: (game: SeatedGame) => void;
}

/** 纸笺: a taste of the case, and the ways into it. First the one the player most likely wants. */
function Note({ card, leaving, onOpen, onEnter }: NoteProps) {
  const begun = unfinishedOf(card);
  const game = begun ?? card.games?.[0];
  const intoBook = card.loose ? undefined : { label: '开卷', onPress: onOpen };
  const intoGame = game && { label: wayInto(game), onPress: () => onEnter(game) };
  const [first, second] = (begun ? [intoGame, intoBook] : [intoBook, intoGame]).filter(way => way !== undefined);
  return (
    <Paper lift="high" className="home-note-paper">
      {leaving && <Waiting className="absolute right-2 bottom-full mb-3">正在取卷宗</Waiting>}
      <When era={card.era} place={card.place} />
      <Rule className="my-2 short:my-1.5" />
      {!card.loose && <ScrollFade className="home-blurb"><Blurb text={card.teaser} /></ScrollFade>}
      <Facts card={card} game={card.loose ? game : begun} />
      <div className="home-note-actions">
        <InkButton {...first} />
        {second && <TextButton {...second} className="home-note-other" />}
      </div>
    </Paper>
  );
}
