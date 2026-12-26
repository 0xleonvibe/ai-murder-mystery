'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

import { Option, Paper, ScrollFade, useStage } from '@/components/kit';
import type { DeductionView } from '@/types/case';

import { centre } from '../dossier/centre';
import './Explanations.css';
import { amount } from './words';

type Explanation = NonNullable<DeductionView['options']>[number];

interface ExplanationsProps {
  options: readonly Explanation[];
  picked?: string;
  onPick: (id: string) => void;
}

/** The ways in which it all might fit together. A wrong one is crossed out, with the reason next to it. */
export function Explanations({ options, picked, onPick }: ExplanationsProps) {
  return (
    <Paper lift="high" className="explanations">
      {/* On a small screen the last one may be out of sight: this says that there is one. */}
      <h3 className="printed">{amount(options.length)}种说法，哪一种说得通？</h3>
      <ScrollFade>
        <ul>
          {options.map((option, i) => <Line key={option.id} {...option} turn={i} chosen={option.id === picked} onPick={onPick} />)}
        </ul>
      </ScrollFade>
    </Paper>
  );
}

interface LineProps extends Explanation {
  /** Its place in the row in which they come up. */
  turn: number;
  chosen: boolean;
  onPick: (id: string) => void;
}

function Line({ id, text, wrong, turn, chosen, onPick }: LineProps) {
  const { reducedMotion } = useStage();
  const line = useRef<HTMLLIElement>(null), wasWrong = useRef(wrong !== undefined);
  // The reason makes it longer: on a small screen its end would be out of sight.
  useEffect(() => {
    if (wrong && !wasWrong.current) centre(line.current, reducedMotion ? 'auto' : 'smooth');
    wasWrong.current = wrong !== undefined;
  }, [wrong, reducedMotion]);
  return (
    <li ref={line} style={{ '--turn': turn } as CSSProperties}>
      <Option label={text} chosen={chosen} struck={wrong !== undefined} note={wrong} onPress={() => onPick(id)} />
    </li>
  );
}
