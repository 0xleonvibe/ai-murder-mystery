// The best rank of every case on this device. The server works it out from the rooms this browser has a seat in, but
// finished rooms are deleted after a week.

import type { Id, ScoreView } from '@/types/case';

import { readStored, writeStored } from './storage.ts';

type Rank = ScoreView['rank'];

const KEY = 'mm-records';
const BEST_FIRST: readonly Rank[] = ['S', 'A', 'B', 'C'];

/** Notes a rank and returns the best one so far, or undefined while the case has never been closed here. */
export function keepRecord(caseId: Id, rank?: Rank): Rank | undefined {
  const records = (readStored(KEY) ?? {}) as Partial<Record<Id, unknown>>;
  const best = BEST_FIRST.find(candidate => candidate === rank || candidate === records[caseId]);
  if (best !== records[caseId]) writeStored(KEY, { ...records, [caseId]: best });
  return best;
}
