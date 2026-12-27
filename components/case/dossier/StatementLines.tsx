'use client';

import { Dab, Tied } from '@/components/kit';
import type { CardView, Id } from '@/types/case';

import { Disproof } from './Disproof';
import { sought } from './sought';
import './StatementLines.css';

interface StatementLinesProps {
  statements: readonly CardView[];
  /** The one the page was opened for. */
  focus?: Id;
  unseen?: readonly Id[];
}

/** What somebody said, as it was taken down: the time it is about, the words, and what became of them. */
export function StatementLines({ statements, focus, unseen }: StatementLinesProps) {
  return (
    <ul className="statement-lines">
      {statements.map(statement => {
        const { id, time, title, broken } = statement;
        return (
          <li key={id} ref={id === focus ? sought : undefined} className="statement-line" data-sought={id === focus || undefined}>
            <span className="statement-line-time">{time && <Tied text={time} />}</span>
            <div className="statement-line-words">
              <p>{broken ? <s className="struck"><Tied text={title} /></s> : <Tied text={title} />}</p>
              {broken && <Disproof of={statement} />}
            </div>
            {unseen?.includes(id) && <Dab className="statement-line-dab" />}
          </li>
        );
      })}
    </ul>
  );
}
