'use client';

import { feedback, Paper, Tied } from '@/components/kit';
import { act, usePending } from '@/lib/client/case-store';
import { present } from '@/lib/client/moments';
import type { CaseAction, HintView, Id } from '@/types/case';

import './Strip.css';

/** What each fold does, from vague to exact. The last one is for whoever has heard it all and needs to be believed again. */
const LABELS = ['说个大概', '再说细点', '直接告诉我', '再说一遍'];

interface StripProps {
  hint: HintView;
  /** A question of the board. Left out: what to do next. */
  about?: Id;
  /** Said after the last fold. */
  end?: string;
}

/** A folded strip of paper. Every fold that is opened says the same thing more exactly, for a price. */
export function Strip({ hint: { said, price }, about, end }: StripProps) {
  const action: CaseAction = about ? { type: 'hint', about } : { type: 'hint' };
  const pending = usePending(action);
  const unfold = async () => {
    feedback('page');
    await present(await act(action), { skipLines: true });
  };
  return (
    <Paper cut="chit" className="strip">
      <div role="status">{said.map((text, i) => <p key={i} className="strip-fold"><Tied text={text} /></p>)}</div>
      {price === undefined && end && <p className="strip-end"><Tied text={end} /></p>}
      {price !== undefined && (
        <button type="button" className="strip-flap" data-left={LABELS.length - 1 - said.length} aria-busy={pending} onClick={() => void unfold()}>
          <span><b>{LABELS[said.length]}</b><span>{price ? `扣 ${price} 分` : '不扣分'}</span></span>
        </button>
      )}
    </Paper>
  );
}
