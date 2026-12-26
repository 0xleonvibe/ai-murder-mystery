'use client';

import type { ReactNode } from 'react';

import { Paper, Rule, Volume } from '@/components/kit';
import { hostOf } from '@/lib/client/view';

import { NameSeal } from '../finale/NameSeal';
import { useView } from '../useView';
import './CaseBook.css';

interface CaseBookProps {
  shut: boolean;
  /** There is a paper band round the cover. */
  banded: boolean;
  /** Pressed on the band. */
  children?: ReactNode;
}

/** The file of the case as one thread-bound volume, open at its last page until the cover comes down on it. */
export function CaseBook({ shut, banded, children }: CaseBookProps) {
  const { assets, case: { theme, title }, detectives } = useView();
  const detective = hostOf(detectives)?.name ?? '';
  return (
    <div className="case-book" data-shut={shut || undefined} data-banded={banded || undefined}>
      <Paper lift="flat" className="case-book-page">
        <p className="woodtype"><span>以上所述，</span><span>句句属实。</span></p>
        <p><span className="printed">侦探</span><b>{detective}</b></p>
        <NameSeal name={detective} />
      </Paper>
      <div className="case-book-cover">
        <i className="case-book-lining" />
        {/* The large picture is only decoded for a cover that can be seen: the small one is there at once. */}
        <div className="case-book-front"><Volume theme={theme} title={title} art={assets?.keyart} turn={shut ? 'facing' : 'right'} /></div>
      </div>
      <Paper className="case-book-band"><Rule /><div>{children}</div><Rule flip /></Paper>
    </div>
  );
}
