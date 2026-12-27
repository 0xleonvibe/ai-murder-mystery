'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { bringIntoView, InkButton, Option, Paper, ScrollFade } from '@/components/kit';
import { countOf } from '@/lib/numerals';
import type { DeductionView } from '@/types/case';

import './Explanations.css';

type Explanation = NonNullable<DeductionView['options']>[number];

interface ExplanationsProps {
  options: readonly Explanation[];
  onSettle: (id: string) => void;
}

/** The ways in which it all might fit together. One is ticked, and the seal settles it. A wrong one is crossed out, with the reason next to it. */
export function Explanations({ options, onSettle }: ExplanationsProps) {
  const [ticked, setTicked] = useState<string>();
  const choice = options.find(({ id, wrong }) => id === ticked && wrong === undefined)?.id;
  const seal = useRef<HTMLButtonElement>(null);
  const tick = (id: string) => {
    setTicked(id);
    bringIntoView(seal.current, 'smooth');
  };
  return (
    <Paper lift="high" className="explanations">
      {/* On a small screen the last one may be out of sight: this says that there is one. */}
      <h3 className="explanations-ask printed">{countOf(options.length)}种说法，哪一种说得通？选错扣一分。</h3>
      <ScrollFade className="explanations-list">
        <ul>
          {options.map((option, i) => <Line key={option.id} {...option} turn={i} chosen={option.id === choice} onTick={tick} />)}
        </ul>
      </ScrollFade>
      <InkButton ref={seal} label="定下来" disabledReason={choice ? undefined : '先勾一种说法'} onPress={() => { if (choice) onSettle(choice); }} className="explanations-seal" />
    </Paper>
  );
}

interface LineProps extends Explanation {
  /** Its place in the row in which they come up. */
  turn: number;
  chosen: boolean;
  onTick: (id: string) => void;
}

function Line({ id, text, wrong, turn, chosen, onTick }: LineProps) {
  const line = useRef<HTMLLIElement>(null), wasWrong = useRef(wrong !== undefined);
  // The reason makes it longer: on a small screen its end would be out of sight.
  useEffect(() => {
    if (wrong && !wasWrong.current) bringIntoView(line.current, 'smooth');
    wasWrong.current = wrong !== undefined;
  }, [wrong]);
  return (
    <li ref={line} data-wrong={wrong !== undefined || undefined} style={{ '--turn': turn } as CSSProperties}>
      <Option label={text} chosen={chosen} struck={wrong !== undefined} note={wrong} onPress={() => onTick(id)} />
    </li>
  );
}
