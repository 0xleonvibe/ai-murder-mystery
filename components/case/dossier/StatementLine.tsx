'use client';

import type { Ref } from 'react';

import { Dab, Stamp, Tied } from '@/components/kit';
import type { CardView } from '@/types/case';

import { useView } from '../useView';
import { brokenBy } from './brokenBy';
import './StatementLine.css';

interface StatementLineProps {
  ref?: Ref<HTMLLIElement>;
  statement: CardView;
  fresh?: boolean;
  /** The page was opened at this one. */
  sought?: boolean;
}

/** One statement as it was taken down: the time it is about, the words, and what became of them. */
export function StatementLine({ ref, statement, fresh, sought }: StatementLineProps) {
  const words = <Tied text={statement.title} />;
  return (
    <li ref={ref} className="statement-line" data-sought={sought || undefined}>
      <span className="statement-line-time">{statement.time}</span>
      <span>{statement.broken ? <s className="struck">{words}</s> : words}</span>
      {statement.broken && <Fate statement={statement} />}
      {fresh && <Dab />}
    </li>
  );
}

function Fate({ statement }: { statement: CardView }) {
  const proof = brokenBy(useView(), statement);
  return (
    <span className="statement-line-fate">
      <Stamp kind="untrue" />
      {proof ? `被${proof.kind === 'statement' ? `${proof.brief}的话` : ''}「${proof.title}」拆穿` : '已经拆穿'}
    </span>
  );
}
