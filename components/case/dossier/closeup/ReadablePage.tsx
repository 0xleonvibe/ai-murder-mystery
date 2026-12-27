'use client';

import { motion } from 'motion/react';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

import { bringIntoView, Cord, feedback, Icon, Paper, Pin, ScrollFade, Tied } from '@/components/kit';
import type { EvidenceView, Id } from '@/types/case';

import './ReadablePage.css';
import { RingsBelow } from './RingsBelow';

interface ReadablePageProps {
  evidence: EvidenceView;
  opened: Id | null;
  note: ReactNode;
  onOpen: (id: Id) => void;
  /** The hole in the tag that is tied to it. */
  eyelet: RefObject<HTMLElement | null>;
}

/** A document, unfolded to be read. Its details are ringed below the text, and what they reveal is laid at its foot. */
export function ReadablePage({ evidence: { title, document, points }, opened, note, onOpen, eyelet }: ReadablePageProps) {
  const pin = useRef<HTMLElement>(null);
  const pressed = useRef<HTMLElement>(null), next = useRef<HTMLButtonElement>(null);
  const unread = points.filter(({ text }) => text === undefined);

  // The chit takes its room from the text, and more of it once the words are there. The ring stays in sight.
  useEffect(() => {
    const page = pressed.current?.closest('.readable-text');
    if (!opened || !page) return;
    const sizes = new ResizeObserver(() => bringIntoView(pressed.current, 'smooth'));
    sizes.observe(page);
    return () => sizes.disconnect();
  }, [opened]);

  return (
    <>
      <motion.article
        aria-label={`${title}的内容`}
        className="readable"
        initial={{ transform: 'translate(-6%, 8%) rotate(-3deg)', opacity: 0 }}
        animate={{ transform: 'translate(0%, 0%) rotate(-0.6deg)', opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 0.84, 0.28, 1] }}
      >
        <Paper lift="flat" aria-hidden className="readable-leaf" />
        <Paper lift="high" className="readable-sheet">
          <Pin ref={pin} className="readable-pin" />
          <ScrollFade className="readable-text">
            <p className="ruled whitespace-pre-wrap">{document && <Tied text={document} />}</p>
            {points.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
                {points.map(({ id, label, text }) => (
                  <button
                    key={id}
                    ref={id === unread[0]?.id ? next : undefined}
                    type="button"
                    className="ringed"
                    aria-expanded={id === opened}
                    aria-label={`细看${label}`}
                    onClick={event => {
                      feedback('examine');
                      pressed.current = event.currentTarget;
                      onOpen(id);
                    }}
                  >
                    {label}
                    {text !== undefined && <Icon name="check" className="text-print" />}
                  </button>
                ))}
              </div>
            )}
          </ScrollFade>
          {!note && unread.length > 0 && <RingsBelow key={unread[0].id} count={unread.length} ring={next} />}
        </Paper>
        {note}
      </motion.article>
      <Cord from={pin} to={eyelet} />
    </>
  );
}
