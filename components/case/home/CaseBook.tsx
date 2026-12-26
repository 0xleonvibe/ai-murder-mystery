'use client';

import { motion } from 'motion/react';
import { useEffect, useEffectEvent, useRef } from 'react';

import { BrassButton, Layer } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import type { CaseCard } from '@/types/case';

import { Application } from './Application';
import { ClassicRules } from './ClassicRules';
import { Introduction } from './Introduction';
import { OpenBook } from './OpenBook';
import { Suspects } from './Suspects';
import { useApplication } from './useApplication';

const RULES = 'rules';
/** Behind the book the shelf comes to light again. Once the cover has fallen shut, the volume is one of those on it. */
const CLEARING = { duration: 0.4, delay: 0.1 }, GONE = { duration: 0.16, delay: 0.42 };

/** 案件页: the volume in hand, opened. What the case is about, who is involved, and the form that starts it. */
export function CaseBook({ card, onClose }: { card: CaseCard; onClose: () => void }) {
  const { layers, openLayer, closeLayer } = useNav();
  const root = useRef<HTMLDivElement>(null);
  const filledIn = useApplication(card);
  const rulesOpen = layers.includes(RULES);

  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && !rulesOpen) onClose();
  });
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, []);

  return (
    <motion.div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={card.title}
      tabIndex={-1}
      className="book-layer"
      initial={false}
      animate={{ opacity: 1 }} // for a book that is taken again in the moment it has gone
      exit={{ opacity: 0, transition: GONE }}
    >
      <motion.div className="book-scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: CLEARING }} transition={{ duration: 0.3 }} />
      <OpenBook
        theme={card.theme}
        title={card.title}
        art={card.keyart}
        text={<Introduction card={card} />}
        pictures={<Suspects suspects={(filledIn.script ?? card).suspects} />}
        form={<Application card={card} filledIn={filledIn} onRules={() => openLayer(RULES)} />}
      />
      <BrassButton icon="back" aria-label="放回书架" onPress={onClose} className="book-back" />
      <Layer title="入局的规矩" open={rulesOpen} onClose={() => closeLayer(RULES)}><ClassicRules card={card} rules={filledIn.rules} onChange={filledIn.agree} /></Layer>
    </motion.div>
  );
}
