import type { Attempt } from './notes';

const NUMERALS = ['零', '一', '两', '三', '四', '五', '六'];

/** A number in front of a measure word: 「两张」. */
export function amount(count: number): string {
  return NUMERALS[count] ?? String(count);
}

/** What to do while the slots are being filled. */
export function ofPlacing(slots: number, placed: number): string {
  if (placed === 0) return `挑${amount(slots)}张放上来。按住一张，能看全文。`;
  return placed < slots ? `还差${amount(slots - placed)}张。` : '放好了，连起来看看。';
}

/** What came of a combination that does not hold, and what to do about it. */
export function ofAttempt({ cards: { length }, hits }: Attempt): string {
  return hits === 0
    ? `${amount(length)}张都用不上。点它们放回去，换别的。`
    : `有${amount(hits)}张用得上。点${amount(length - hits)}张放回去，换别的。`;
}
