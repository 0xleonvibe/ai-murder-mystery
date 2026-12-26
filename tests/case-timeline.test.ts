// The hours of the case file (components/case/dossier/timeline.ts): one row of moments out of what everybody knows and what
// somebody claims.

import { momentsOf } from '../components/case/dossier/timeline.ts';
import type { CardView } from '@/types/case';
import { check, finish } from './support/check.ts';

const said = (id: string, time: string, at?: number): CardView => ({ id, kind: 'statement', title: id, brief: '', time, at });
const known = (text: string, time: string, at?: number) => ({ text, time, at });
type Known = ReturnType<typeof known>;
const row = (publicTimeline: Known[], statements: CardView[]) =>
  momentsOf({ statements, case: { publicTimeline } as unknown as Parameters<typeof momentsOf>[0]['case'] });
const shown = (moments: ReturnType<typeof row>) => moments.map(({ time, known, claimed }) => `${time} ${known.join()} ${claimed.map(({ id }) => id).join()}`.trim()).join(' | ');

console.log('Timeline:');
const evening = row([known('dinner', '19:30'), known('dark', '21:10')], [said('st_2', '21:10'), said('st_1', '20:00'), said('st_3', '')]);
check('events and dated statements, in the order of the clock', shown(evening) === '19:30 dinner | 20:00  st_1 | 21:10 dark st_2', shown(evening));
check('each says how long after the one before it', evening.map(({ since }) => since).join() === '0,30,70');

const watches = row([known('gates shut', '戌时', 1140)], [said('st_1', '戌时三刻', 1185), said('st_2', '戌时三刻', 1190), said('st_3', '亥时', 1260), said('st_4', '戌时三刻', 1270)]);
check('the same words twice in a row are one moment', shown(watches) === '戌时 gates shut | 戌时三刻  st_1,st_2 | 亥时  st_3 | 戌时三刻  st_4', shown(watches));
check('and no two moments share their place', new Set(watches.map(({ at }) => at)).size === watches.length);

finish();
