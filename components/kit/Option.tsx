'use client';

import { Dab } from './Dab';
import { feedback } from './feedback';
import { Icon } from './Icon';
import { Paper } from './Paper';
import { Tied } from './Tied';

interface OptionProps {
  label: string;
  /** Second line: what it costs, or why it was wrong. */
  note?: string;
  /** Set when one of several has to be picked: a box to tick stands in front of it. */
  chosen?: boolean;
  /** Stands there instead of the box: 甲, 乙, 丙. The chosen one is then underlined. */
  mark?: string;
  /** Asked before. It can be asked again. */
  used?: boolean;
  /** Ruled out: crossed out in red pencil and no longer a button. */
  struck?: boolean;
  fresh?: boolean;
  /** With the element that was pressed, for whoever wants to carry it off. */
  onPress: (option: HTMLElement) => void;
}

/** 条子: one line out of several on paper. A question to ask, an explanation, a motive. */
export function Option({ label, note, chosen, mark, used, struck, fresh, onPress }: OptionProps) {
  const text = <Tied text={label} />;
  const face = (
    <Paper cut="chit" lift={used || struck ? 'flat' : 'low'} className="option-paper">
      {mark ? <b aria-hidden className="option-mark">{mark}</b>
        : chosen !== undefined && <i aria-hidden className="option-box">{chosen && <Icon name="check" />}</i>}
      <span className="option-label">{struck ? <s className="struck">{text}</s> : mark && chosen ? <span className="kept">{text}</span> : text}</span>
      {note && <span className="option-note"><Tied text={note} /></span>}
      {used && <span className="option-tick"><Icon name="check" /><span className="sr-only">已问过</span></span>}
      {fresh && <Dab />}
    </Paper>
  );
  if (struck) return <div className="option">{face}</div>;
  return <button type="button" className="option" data-used={used || undefined} aria-pressed={chosen} onClick={({ currentTarget }) => { feedback('tap'); onPress(currentTarget); }}>{face}</button>;
}
