'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useStage } from '@/components/kit';
import { Boundary } from '@/components/shared/Boundary';
import { useMoment, type Moment } from '@/lib/client/moments';
import { useNav } from '@/lib/client/nav';
import { usePreload } from '@/lib/client/preload';

import { useView } from '../useView';
import { Breakthrough } from './moments/Breakthrough';
import { Gains } from './moments/Gains';
import { Lines } from './moments/Lines';
import { NewPlaces } from './moments/NewPlaces';
import { Reminder } from './moments/Reminder';
import { Setback } from './moments/Setback';
import { StageChange } from './moments/StageChange';
import './Performance.css';
import { useSettled } from './useSettled';

interface Act {
  play: ReactNode;
  /** 0–1, how dark the screen gets underneath. */
  night?: number;
}

/** What came of the player's actions: one thing at a time, on top of whatever screen is open. */
export function Performance() {
  const { moment, done, skip } = useMoment();
  const { overlay } = useStage();
  const { screen, layers } = useNav();
  const view = useView();
  const before = useSettled(view);
  const act = moment && actOf(moment);

  // Whatever has just been found is going to be held up in a moment.
  usePreload(view.evidence.filter(card => !before.evidence.some(({ id }) => id === card.id)).map(({ id }) => view.assets?.evidence[id]?.src ?? ''));

  useEffect(() => { if (moment && !act) done(); });

  /** null: the screen it happened on shows it. */
  function actOf(now: Moment): Act | null {
    switch (now.kind) {
      case 'lines':
        return { night: 0.5, play: <Lines lines={now.lines} onDone={done} onSkip={skip} /> };
      case 'effect':
        if (now.action.type !== 'confront') return null;
        if (now.effect === 'breakthrough') return { play: <Breakthrough action={now.action} before={before.credibility} onDone={done} /> };
        return now.effect === 'credibility_lost' ? { play: <Setback onDone={done} /> } : null;
      case 'cards': {
        // In a scene the thing itself rises out of the picture.
        const inPicture = screen === 'scene' && !layers.length;
        const finds = now.cards.filter(({ kind }) => (inPicture ? kind === 'fact' : kind !== 'statement'));
        const statements = now.cards.filter(({ kind }) => kind === 'statement');
        if (!finds.length && !statements.length) return null;
        return { night: finds.length ? 0.72 : 0, play: <Gains finds={finds} statements={statements} onDone={done} /> };
      }
      case 'scenes':
        return { night: 0.72, play: <NewPlaces scenes={now.scenes} onDone={done} /> };
      case 'tip':
        return { play: <Reminder text={now.text} onDone={done} /> };
      case 'stage':
      case 'ending':
        return { play: <StageChange moment={now} onDone={done} /> };
    }
  }

  const night = act?.night ?? 0;
  return (
    <>
      <i aria-hidden className="performance-cloth" />
      {overlay && createPortal(
        <AnimatePresence>
          {night > 0 && <motion.i key="night" className="performance-night" initial={{ opacity: 0 }} animate={{ opacity: night }} exit={{ opacity: 0, transition: { duration: 0.22 } }} transition={{ duration: 0.3 }} />}
        </AnimatePresence>,
        overlay,
      )}
      {act && <Boundary key={moment.id} fallback={() => <PassedOver onDone={done} />}>{act.play}</Boundary>}
    </>
  );
}

/** A moment that broke must not hold up the ones behind it, the next stage least of all. */
function PassedOver({ onDone }: { onDone: () => void }) {
  useEffect(onDone);
  return null;
}
