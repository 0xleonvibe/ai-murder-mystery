'use client';

import type { CSSProperties } from 'react';

import { feedback, Option, Paper, Portrait, ScrollFade } from '@/components/kit';
import { culpritWords } from '@/components/shared/culprit';
import type { Id } from '@/types/case';

import { AtHand } from '../finale/AtHand';
import { useView } from '../useView';
import './Choices.css';
import type { Blank, Draft } from './draft';

interface ChoicesProps {
  blank: Blank;
  draft: Draft;
  /** `from`: what was tapped, a photograph or a slip. */
  onPick: (id: Id, from: HTMLElement) => void;
  /** This photograph has just been taken away. */
  taken?: Id;
}

/** What can go into the open blank: photographs of the suspects, or four slips of paper. */
export function Choices({ blank, draft, onPick, taken }: ChoicesProps) {
  const { suspects, accusationForm, case: { theme } } = useView();
  const question = blank === 'culprit' ? culpritWords(theme).question : questionAbout(blank, suspects.find(({ id }) => id === draft.culprit)?.name);
  return (
    <AtHand label={question}>
      <Paper cut="chit" className="choices-question">{question}</Paper>
      {blank === 'culprit'
        ? <Photographs chosen={draft.culprit} taken={taken} onPick={onPick} />
        : <Slips options={accusationForm?.[blank === 'method' ? 'methods' : 'motives'] ?? []} chosen={draft[blank]} onPick={onPick} />}
    </AtHand>
  );
}

function questionAbout(blank: 'method' | 'motive', culprit = ''): string {
  const name = [...culprit].length <= 6 ? culprit : '';
  return name + (blank === 'method' ? '是怎么做到的？' : '为什么要这么做？');
}

/** Nothing on a desk lies quite straight. */
const TILTS = [-2.2, 1.4, -0.8, 2, -1.5];

function Photographs({ chosen, taken, onPick }: { chosen?: Id; taken?: Id; onPick: ChoicesProps['onPick'] }) {
  const { suspects, assets, accusationForm } = useView();
  return (
    <ScrollFade axis="x" className="choices-photographs">
      {accusationForm?.suspects.map(({ id, name, rejected }, i) => {
        const print = <Portrait sprites={assets?.sprites[id]} name={name} dim={rejected} tilt={TILTS[i % TILTS.length]} className="regular:[--border:6px]" />;
        const style = { '--letters': [...name].length } as CSSProperties;
        if (rejected) {
          return (
            <span key={id} role="img" className="choices-photograph" aria-label={`${name}，指认过，已驳回`} style={style} data-rejected>
              {print}
              <Paper cut="chit" className="choices-rejected printed">已驳回</Paper>
            </span>
          );
        }
        return (
          <button
            key={id}
            type="button"
            className="choices-photograph"
            aria-pressed={chosen === id}
            aria-label={[name, suspects.find(person => person.id === id)?.title].filter(Boolean).join('，')}
            style={style}
            data-taken={taken === id || undefined}
            onClick={event => { feedback('tap'); onPick(id, event.currentTarget.querySelector<HTMLElement>('.portrait')!); }}
          >
            {print}
          </button>
        );
      })}
    </ScrollFade>
  );
}

const ORDINALS = '甲乙丙丁';

function Slips({ options, chosen, onPick }: { options: { id: Id; text: string }[]; chosen?: Id; onPick: ChoicesProps['onPick'] }) {
  return (
    <ScrollFade className="choices-slips">
      <ul>
        {options.map(({ id, text }, i) => (
          <li key={id} className="choices-slip" style={{ '--n': i } as CSSProperties}>
            <Option label={text} mark={ORDINALS[i]} chosen={chosen === id} onPress={slip => { feedback('record', 'success'); onPick(id, slip); }} />
          </li>
        ))}
      </ul>
    </ScrollFade>
  );
}
