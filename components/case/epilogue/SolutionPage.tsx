'use client';

import { Portrait, SheetHead, Stamp, Tied, Words } from '@/components/kit';
import { culpritWords } from '@/components/shared/culprit';
import { cn } from '@/lib/utils';

import { useView } from '../useView';
import { roleOf } from './roles';
import './SolutionPage.css';

/** More letters than this are set smaller. */
const LONG_NAME = 5;

/** The same form the detective had to fill in, with the right answers. */
export function SolutionPage() {
  const view = useView();
  const truth = view.epilogue?.truth;
  const culprit = truth && roleOf(view, truth.culpritId);
  if (!culprit) return null;
  const isLong = culprit.name.length > LONG_NAME;
  return (
    <article className="solution">
      <SheetHead title="真相" />
      <div className="solution-culprit" data-long={isLong || undefined}>
        <Portrait sprites={culprit.sprites} tilt={-2} />
        <p>
          <span className="printed">{culpritWords(view.case.theme).label}</span>
          <b className={cn('woodtype', isLong ? 'text-sub' : 'text-title')}><Words text={culprit.name} /></b>
          <small><Words text={culprit.title} /></small>
        </p>
        <Stamp kind="concluded" className="mb-1 self-end [--stamp:66px]" />
      </div>
      <dl>
        <dt className="printed">手法</dt><dd><Tied text={truth.method} /></dd>
        <dt className="printed">动机</dt><dd><Tied text={truth.motive} /></dd>
      </dl>
    </article>
  );
}
