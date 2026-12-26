'use client';

import { Sheet, SheetHead, TextButton, Tied, useStage } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { useNav } from '@/lib/client/nav';
import { countOf } from '@/lib/numerals';
import type { CaseView } from '@/types/case';

import { Onward } from '../map/Onward';
import { useView } from '../useView';
import './Assistant.css';
import { Company } from './Company';
import { Strip } from './Strip';

/** What the hints have cost so far. It is taken off the score of everybody. */
function usedBy({ hintsUsed, detectives }: CaseView): string | undefined {
  return hintsUsed ? `${detectives.length > 1 ? '全队' : ''}已用${countOf(hintsUsed)}次提示` : undefined;
}

/** Whether more questions will come is not for the player to know. */
function noneOpen({ deductions, canAdvance }: CaseView): string {
  if (canAdvance) return deductions.length ? '都解开了，线索也够了。' : '眼下没有，线索也够了。';
  return deductions.length ? '冒出来的都解开了，接着往下查。' : '眼下没有。查到新东西，疑问自己会冒出来。';
}

/** 助手: what to do next, and every question that is still open, said as plainly as wanted, on strips of folded paper. */
export function Assistant() {
  const view = useView();
  const { layout } = useStage();
  const { go } = useNav();
  const { canAdvance, credibility, deductions, hint, tips } = view;
  const open = deductions.filter(({ status }) => status !== 'solved');
  return (
    <div className="assistant">
      <Company view={view} />
      <Sheet label="助手" flow={layout === 'tall'} className="assistant-page" footer={canAdvance && <Onward />}>
        <SheetHead title="现在该做什么" note={usedBy(view)} />
        {credibility === 0 && <p className="mb-3 text-body font-semibold"><Tied text="没人信你的话了。问一次，信誉就回到两格。" /></p>}
        {hint && <Strip hint={hint} end={canAdvance ? undefined : '先照着做，做完再来问。'} />}
        <header className="mt-6 mb-1 flex items-center justify-between">
          <h2 className="printed">还没解开的疑问</h2>
          {open.length > 0 && <TextButton label="去推理" onPress={() => go('board')} />}
        </header>
        {open.length === 0 && <p className="text-body font-semibold text-ink-soft"><Phrases text={noneOpen(view)} /></p>}
        <ul className="grid gap-5">
          {open.map(({ id, question, hint: said }) => (
            <li key={id}>
              <p className="mb-2 text-body font-bold"><Tied text={question} /></p>
              {said && <Strip hint={said} about={id} end="只能说到这儿，剩下的得你来想。" />}
            </li>
          ))}
        </ul>
        {tips.length > 0 && (
          <>
            <h2 className="printed mt-6 mb-1">提醒过的事</h2>
            <ul className="grid gap-2 pb-3">{tips.map(tip => <li key={tip} className="text-body font-semibold"><Tied text={tip} /></li>)}</ul>
          </>
        )}
      </Sheet>
    </div>
  );
}
