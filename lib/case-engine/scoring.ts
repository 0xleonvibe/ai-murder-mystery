// Final score. Only shown together with the truth, because the parts reveal which answers were right.

import type { CaseFile, CaseState, Id, ScoreView } from '@/types/case';

import { countOf } from '../numerals.ts';
import { accusationKey } from './rules.ts';
import { HINT_PRICE, hasIn } from './state.ts';

const MOST_FOR_HINTS = 20;

const share = (got: number, total: number, points: number): number => (total ? Math.round((got / total) * points) : points);
const part = (label: string, got: number, max: number, reason: string): ScoreView['parts'][number] => ({ label, got, max, ...(got < max ? { reason } : {}) });

export function scoreCase(file: CaseFile, state: CaseState): ScoreView {
  const has = hasIn(state);
  const { accusation, counters } = state;
  const culprit = accusation?.culpritId === file.solution.culpritId;
  // Method and motive only count for the right person: guessing them while accusing somebody else proves nothing.
  const method = culprit && file.solution.methods.some(option => option.correct && option.id === accusation?.methodId);
  const motive = culprit && file.solution.motives.some(option => option.correct && option.id === accusation?.motiveId);
  const won = state.ending === 'perfect' || state.ending === 'solved';
  const core = file.deductions.filter(entry => entry.core);
  const missing = (things: { id: Id }[]): number => things.filter(({ id }) => !has(id)).length;
  const unsolved = missing(core.map(({ fact }) => fact)), unfound = missing(file.evidence), unbroken = missing(file.contradictions);
  const doubts = [unsolved && `还有${countOf(unsolved)}个没解开`, counters.deductionMisses && `解释选错${countOf(counters.deductionMisses)}次`].filter(Boolean).join('，');

  const parts = [
    // Nobody has died in the tutorial.
    part(file.theme === 'tutorial' ? '指认对了人' : '指认凶手', culprit ? 30 : 0, 30, '指错了人'),
    part('作案手法', method ? 15 : 0, 15, culprit ? '手法选错了' : '人不对，手法不算'),
    part('作案动机', motive ? 15 : 0, 15, culprit ? '动机选错了' : '人不对，动机不算'),
    part('当面对决', won ? 15 - 5 * counters.showdownMisses : 0, 15, culprit ? `出错牌${countOf(counters.showdownMisses)}次` : '没有走到这一步'),
    part('核心疑问', Math.max(0, share(core.length - unsolved, core.length, 10) - counters.deductionMisses), 10, doubts),
    part('证物收集', share(file.evidence.length - unfound, file.evidence.length, 10), 10, `漏了${countOf(unfound)}件`),
    part('拆穿证词', share(file.contradictions.length - unbroken, file.contradictions.length, 5), 5, `还有${countOf(unbroken)}句没拆穿`),
  ];
  const price = HINT_PRICE * counters.hints, penalty = Math.min(MOST_FOR_HINTS, price);
  if (penalty) {
    const each = price > penalty ? `最多扣${countOf(MOST_FOR_HINTS)}分` : `每次扣${countOf(HINT_PRICE)}分`;
    parts.push(part('使用提示', -penalty, 0, `问了${countOf(counters.hints)}次，${each}`));
  }

  const total = Math.max(0, parts.reduce((sum, { got }) => sum + got, 0));
  // An unsolved case is a C whatever was collected on the way; a second attempt cannot do better than B.
  const earned = total >= 90 ? 'S' : total >= 75 ? 'A' : total >= 60 ? 'B' : 'C';
  const rank = !won ? 'C' : state.retries && (earned === 'S' || earned === 'A') ? 'B' : earned;
  const misjudged = file.characters.some(({ id }) => state.tried.includes(accusationKey(id)));
  const cap = !won ? 'revealed' : misjudged ? 'misjudged' : 'retried';
  return { total, rank, ...(rank === earned ? {} : { cap }), parts };
}
