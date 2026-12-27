'use client';

import { motion } from 'motion/react';
import { useEffect, useState } from 'react';

import { Curtain, Paper, Stamp, useStage } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { audio } from '@/lib/client/audio';
import { useCast } from '@/lib/client/classic/cast';
import { useRoom } from '@/lib/client/classic/store';
import type { RevealInfo } from '@/types/game';

import { Cast } from '../cast/Cast';
import { Backdrop } from '../shell/Backdrop';

/** Everybody in the dark; the one they pointed at; the one it was. How long each of them stands there, in ms. */
const STEPS = [1000, 2300, 3600];

/** Why there is nobody whom the table accuses. */
export const undecided = ({ ballots }: RevealInfo): string => (ballots.length ? '两次平票，没人被指认。' : '没有人投票，没人被指认。');

/** The light goes to whoever was accused, and then to the culprit. A tap goes on at once. */
export function Verdict({ reveal, onDone }: { reveal: RevealInfo; onDone: () => void }) {
  const { reducedMotion } = useStage();
  const people = useCast();
  const { picture } = useRoom().scenario.setting;
  const [step, setStep] = useState(reducedMotion ? STEPS.length - 1 : 0);
  const { accusedCharacterId: accusedId, killerCharacterId: killerId, groupCorrect } = reveal;
  const nameOf = (id: string | null) => people.find(person => person.id === id)?.name ?? '';
  const isOver = step === STEPS.length - 1;

  const next = () => (isOver ? onDone() : setStep(step + 1));
  useEffect(() => {
    if (isOver) audio.play(groupCorrect ? 'win' : 'fail');
    else if (step === 1) audio.play('lamp');
    // The last picture stays until somebody has seen it.
    if (isOver) return;
    const timer = setTimeout(() => setStep(step + 1), STEPS[step]);
    return () => clearTimeout(timer);
  }, [step, isOver, groupCorrect]);

  const lit = isOver ? [killerId] : step === 1 && accusedId ? [accusedId] : [];
  return (
    <Curtain>
      <motion.section aria-label="揭晓" className="classic-verdict" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: 'linear' }} onClick={next}>
        <Backdrop asset={picture} blur dim={0.62} />
        <Cast whole label="这一局的角色" people={people} lit={lit} />
        {/* It has its full height from the start, so that nothing on it or behind it has to move. */}
        <Paper lift="high" className="classic-verdict-paper" data-step={step} aria-live="assertive">
          <p>
            {accusedId
              ? <>大家指认了{isOver && !groupCorrect ? <s className="struck">{nameOf(accusedId)}</s> : <b>{nameOf(accusedId)}</b>}。</>
              : <Phrases text={undecided(reveal)} />}
          </p>
          {/* On a phone it takes two lines, and a name is not to be split. */}
          <p className="classic-verdict-truth text-hero woodtype">
            <span className="inline-block">{groupCorrect ? '凶手正是' : '凶手是'}</span>
            <span className="inline-block">{groupCorrect ? '此人' : nameOf(killerId)}。</span>
          </p>
          {isOver && <Stamp kind={groupCorrect ? 'closed' : 'cold'} animate className="classic-verdict-stamp" />}
        </Paper>
        <button type="button" data-next className="cinema-next" aria-label={isOver ? '看真相' : '继续'}><i /></button>
      </motion.section>
    </Curtain>
  );
}
