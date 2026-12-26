'use client';

import type { ReactNode, Ref } from 'react';

import { Portrait, Sheet, SheetHead, Words } from '@/components/kit';
import { culpritWords } from '@/components/shared/culprit';
import { hostOf } from '@/lib/client/view';
import { numeral } from '@/lib/numerals';
import type { ShowdownView } from '@/types/case';

import { NameSeal } from '../finale/NameSeal';
import { VanishingHead } from '../finale/VanishingHead';
import { useView } from '../useView';
import './Brief.css';

interface BriefProps {
  round: ShowdownView | null;
  /** The part of the page where the rebuttal is laid. */
  bodyRef: Ref<HTMLDivElement>;
  /** The strips that cover the report. */
  children: ReactNode;
  /** What has to be proven. While it is our turn, this is at the foot of the page instead of the oath. */
  demand: ReactNode;
  /** A card has been slapped on it. */
  struck: boolean;
}

/** The sealed report, on the table between the two: it is what the culprit talks against. */
export function Brief({ round, bodyRef, children, demand, struck }: BriefProps) {
  const { case: { theme }, showdown, suspects, detectives, assets } = useView();
  const culprit = suspects.find(({ id }) => id === showdown?.opponentId);
  const detective = hostOf(detectives)?.name ?? '';
  const foot = (
    <div className="brief-foot">
      <div className="brief-sworn">
        <p className="brief-oath woodtype"><span>以上所述，</span><span>句句属实。</span></p>
        <p className="brief-signature"><span className="printed">侦探</span><b>{detective}</b></p>
        <NameSeal name={detective} className="brief-seal" />
      </div>
      {demand}
    </div>
  );
  return (
    <Sheet flow column struck={struck} label="结案呈文" className="brief-page" footer={foot}>
      <VanishingHead>
        <SheetHead title="结案呈文" level={2} className="mb-0">
          {round && <p role="status" className="brief-round printed short:mr-15">第{numeral(round.round)}条，共{numeral(round.totalRounds)}条</p>}
        </SheetHead>
      </VanishingHead>
      <div ref={bodyRef} className="brief-body">
        <div className="brief-accused">
          <Portrait sprites={culprit && assets?.sprites[culprit.id]} tilt={-2} className="brief-photo" />
          <p className="brief-culprit">
            <span className="printed">{culpritWords(theme).label}</span>
            <b className="woodtype text-title compact:text-head"><Words text={culprit?.name ?? ''} /></b>
            <small><Words text={culprit?.title ?? ''} /></small>
          </p>
        </div>
        {children}
      </div>
    </Sheet>
  );
}
