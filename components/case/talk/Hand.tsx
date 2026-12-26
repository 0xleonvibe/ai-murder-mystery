'use client';

import { AnimatePresence, motion } from 'motion/react';
import type { Ref } from 'react';

import { CardTray } from '@/components/kit';
import { useUnseen } from '@/lib/client/unseen';
import type { CardView, Id } from '@/types/case';

import { useView } from '../useView';

/** A card as it stands in the tray, unless that is showing another kind of cards. */
export const cardIn = (tray: HTMLElement | null, id: Id) => tray?.querySelector<HTMLElement>(`[data-card="${id}"]`);

interface HandProps {
  open: boolean;
  /** A card is on its way: hands off. */
  inert: boolean;
  cards: CardView[];
  /** Keys to pick out one kind of card. */
  filters: boolean;
  drawn?: Id;
  /** Tried here before. */
  used: readonly Id[];
  onDraw: (id: Id | undefined) => void;
  ref: Ref<HTMLDivElement>;
}

/** Everything the player can put in front of somebody. It lies before the page for as long as a card is wanted. */
export function Hand({ open, inert, cards, filters, drawn, used, onDraw, ref }: HandProps) {
  const { assets, roomId } = useView();
  const fresh = useUnseen().file;
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          inert={inert}
          className="talk-tray"
          initial={{ transform: 'translateY(46%)', opacity: 0 }}
          animate={{ transform: 'translateY(0%)', opacity: 1 }}
          exit={{ transform: 'translateY(46%)', opacity: 0, transition: { duration: 0.2, ease: [0.6, 0, 0.9, 0.5] } }}
          transition={{ duration: 0.42, ease: [0.16, 0.84, 0.28, 1] }}
        >
          <CardTray
            cards={cards}
            assets={assets?.evidence}
            selected={drawn ? [drawn] : []}
            onSelect={([id]) => onDraw(id)}
            filters={filters}
            memory={`${roomId}/talk`}
            fresh={fresh}
            used={used}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
