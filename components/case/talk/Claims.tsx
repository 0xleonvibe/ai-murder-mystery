'use client';

import type { MouseEvent, Ref } from 'react';
import { flushSync } from 'react-dom';

import { feedback, Paper, Pin, ScrollFade, Stamp, Tied, useStage } from '@/components/kit';
import type { CardView, Id } from '@/types/case';

import './Claims.css';

interface ClaimsProps {
  /** What was taken down of this person's words. */
  words: CardView[];
  chosen?: Id;
  /** On the chosen one, for the cord. */
  pin: Ref<HTMLElement>;
  onChoose: (id: Id | undefined) => void;
}

/**
 * 拆穿: nothing but what somebody has said is left on the page. A sentence that is picked comes up from the paper and
 * moves to the top, the others make room. Picked again, it is put back.
 */
export function Claims({ words, chosen, pin, onChoose }: ClaimsProps) {
  const { reducedMotion } = useStage();
  const listed = [...words.filter(({ broken }) => !broken), ...words.filter(({ broken }) => broken)];
  const choose = (id: Id) => ({ currentTarget: strip }: MouseEvent<HTMLElement>) => {
    feedback('page');
    const before = strip.getBoundingClientRect().top;
    flushSync(() => onChoose(id === chosen ? undefined : id));
    const way = before - strip.getBoundingClientRect().top;
    if (!reducedMotion) strip.animate([{ translate: `0 ${way}px` }, { translate: '0 0' }], { duration: 340, easing: 'cubic-bezier(.16, .84, .28, 1)' });
  };
  return (
    <ScrollFade className="talk-list talk-claims">
      <p className="printed" data-settled={chosen && true}>{chosen ? '拿什么戳穿它？' : '哪一句不实？'}</p>
      <ul>
        {listed.filter(({ id }) => !chosen || id === chosen).map(({ id, title, broken }) => (
          <li key={id}>
            {broken ? (
              <Paper cut="strip" lift="flat" className="claim" data-broken><p><s className="struck"><Tied text={title} /></s></p><Stamp corner kind="untrue" /></Paper>
            ) : (
              <button type="button" aria-pressed={id === chosen} onClick={choose(id)}>
                <Paper cut="strip" lift={id === chosen ? 'high' : 'low'} className="claim"><Tied text={title} /></Paper>
                {id === chosen && <Pin ref={pin} className="claim-pin" />}
              </button>
            )}
          </li>
        ))}
      </ul>
    </ScrollFade>
  );
}
