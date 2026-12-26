'use client';

import { AnimatePresence, motion } from 'motion/react';

import { Art, Lamp, Paper, Slip, Sprite } from '@/components/kit';
import type { Emotion, ImageAsset } from '@/types/case';

import './Backdrop.css';
import type { Role } from './roles';

export interface Scenery {
  art?: ImageAsset;
  /** Only the soft version of it, behind a person. */
  blur?: boolean;
  /** Somebody's portrait, not a place. */
  portrait?: boolean;
  dim?: number;
  people?: { role: Role; emotion?: Emotion }[];
  /** Something that happened: everybody who was there, with their names, and the place on a slip in the corner. */
  event?: { place?: string };
}

/**
 * The painting beside the page, and whoever the page is about. The painting keeps to what the page leaves free, so that
 * its subject is never behind it, and goes over into its own soft version around the edges.
 */
export function Backdrop({ art, blur, portrait, dim, people = [], event }: Scenery) {
  const place = event?.place;
  return (
    <div className="backdrop">
      {art ? <Art asset={art} blur dim={blur ? dim : 0.4} /> : !people.length && <div className="backdrop-lamp"><Lamp scenic size="100%" /></div>}
      <AnimatePresence initial={false}>
        {art && !blur && (
          <motion.div
            key="painting"
            className="backdrop-painting"
            data-portrait={portrait || undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.24 } }}
            transition={{ duration: 0.36, ease: 'linear' }}
          >
            <Art asset={art} dim={dim} />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={people.map(({ role }) => role.id).join(' ')}
          className="backdrop-people"
          data-group={event !== undefined || undefined}
          initial={{ opacity: 0, transform: 'translateY(10px)' }}
          animate={{ opacity: 1, transform: 'translateY(0px)' }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          transition={{ duration: 0.34, ease: [0.16, 0.84, 0.28, 1] }}
        >
          <div className="backdrop-figures">
            {people.map(({ role, emotion }) => (
              <div key={role.id}><Sprite sprites={role.sprites} emotion={emotion} crop={event ? 'full' : 'half'} /></div>
            ))}
          </div>
          {event && (
            <div className="backdrop-names">
              {people.map(({ role: { id, name } }) => <Paper key={id} cut="chit" data-long={name.length > 6 || undefined}>{name}</Paper>)}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      {place && <Slip key={place} title={place} vertical className="backdrop-place" />}
    </div>
  );
}
