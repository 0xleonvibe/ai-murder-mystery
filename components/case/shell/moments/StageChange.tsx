'use client';

import { motion } from 'motion/react';
import { useEffect, useEffectEvent, useState } from 'react';

import { Curtain, feedback, Lamp, Slip, Spine } from '@/components/kit';
import { useFontReady } from '@/lib/client/fonts';
import type { Moment } from '@/lib/client/moments';
import type { CaseStage } from '@/types/case';

import { useView } from '../../useView';
import { useFirstPictures } from '../useFirstPictures';
import './StageChange.css';

interface StageChangeProps {
  moment: Extract<Moment, { kind: 'stage' | 'ending' }>;
  onDone: () => void;
}

const HOLD_MS = 320;
const TITLE_MS = 1500;
/** Nobody waits for a picture longer than this. */
const PATIENCE_MS = 4000;

/** Where every stage begins. */
const MAP = { screen: 'map', params: {} } as const;
const FROM_THE_RIGHT = { transform: 'translate(104%, 0%) rotate(2.4deg)' }, IN_PLACE = { transform: 'translate(0%, 0%) rotate(0deg)' }, TO_THE_LEFT = { transform: 'translate(-104%, 0%) rotate(-1.6deg)' };
const UNSEEN = { opacity: 0 }, SOLID = { opacity: 1 };

const isAct = (stage: CaseStage) => stage === 'act1' || stage === 'act2';

/**
 * The room moves on. Between the investigation and the report the file is closed and opened at another page; everything
 * else goes through the dark. The new stage is put underneath while nobody can see it, and shown once its pictures are
 * there.
 */
export function StageChange({ moment, onDone }: StageChangeProps) {
  const { from, to } = moment.kind === 'stage' ? moment : { from: null, to: 'epilogue' as const };
  const [phase, setPhase] = useState<'closing' | 'shut' | 'opening'>('closing');
  const view = useView();
  const ready = useFirstPictures(phase === 'closing' ? null : view, MAP);

  const isFile = (to === 'accusation' && from !== null) || (from === 'accusation' && isAct(to));
  const title = to === 'showdown' ? '对决' : '';
  const hasTitle = useFontReady(title) && title !== '' && phase !== 'closing';
  /** A cutscene begins in the dark, there is nothing to open. */
  const staysDark = to === 'prologue' || to === 'interlude';

  const open = useEffectEvent(() => (staysDark ? onDone() : setPhase('opening')));
  useEffect(() => {
    if (phase !== 'shut') return;
    const timer = setTimeout(() => open(), !ready ? PATIENCE_MS : title ? TITLE_MS : HOLD_MS);
    return () => clearTimeout(timer);
  }, [phase, ready, title]);

  useEffect(() => { if (isFile) feedback('page'); }, [isFile]);
  useEffect(() => { if (hasTitle) feedback('stage'); }, [hasTitle]);

  const onArrived = () => {
    if (phase === 'closing') {
      moment.swap();
      setPhase('shut');
    } else if (phase === 'opening') onDone();
  };

  const [away, there, gone] = isFile ? [FROM_THE_RIGHT, IN_PLACE, TO_THE_LEFT] : [UNSEEN, SOLID, UNSEEN];
  return (
    <Curtain>
      <motion.div
        className="change"
        data-look={isFile ? 'file' : 'dark'}
        initial={away}
        animate={phase === 'opening' ? gone : there}
        transition={isFile ? { duration: 0.5, ease: [0.16, 0.84, 0.28, 1] } : { duration: phase === 'opening' ? 0.6 : 0.34, ease: 'linear' }}
        onAnimationComplete={onArrived}
      >
        {isFile && (
          <>
            <Spine />
            <Slip title={to === 'accusation' ? '结案呈文' : '接着查'} vertical size="large" className="change-slip" />
          </>
        )}
        {hasTitle && <h1 className="change-title">{title}</h1>}
        {phase === 'shut' && !ready && <Lamp scenic busy level={2} size={150} className="change-lamp" />}
      </motion.div>
    </Curtain>
  );
}
