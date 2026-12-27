import { countOf } from '@/lib/numerals';

import type { Attempt } from './notes';

/** What to do while the slots are being filled. */
export function ofPlacing(slots: number, placed: number): string {
  if (placed === 0) return `挑${countOf(slots)}张放上来。按住一张，能看全文。`;
  return placed < slots ? `还差${countOf(slots - placed)}张。` : '放好了，连起来看看。';
}

/** What came of a combination that does not hold, and what to do about it. */
export function ofAttempt({ cards: { length }, hits }: Attempt): string {
  return hits === 0
    ? `${countOf(length)}张都用不上。点它们放回去，换别的。`
    : `有${countOf(hits)}张用得上。点${countOf(length - hits)}张放回去，换别的。`;
}
