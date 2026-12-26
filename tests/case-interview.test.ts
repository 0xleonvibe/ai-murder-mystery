// The page of an interview in detective mode: what is written on it, what can be done there, and where it leads.
// Run: npm test case-interview

import type { Outcome } from '@/lib/client/moments';
import type { ActionOutcome, CaseView, Id } from '@/types/case';

import { limitsOf } from '../components/case/talk/limits.ts';
import { exchangeOf, faceAt, hasNews, linesOf, restOf, shockOf, triedOn } from '../components/case/talk/lines.ts';
import { adviceOn, waysOn, type Way } from '../components/case/talk/ways.ts';
import { check, finish } from './support/check.ts';
import { ACT1, ACT2, Game, ask, confront, inspect, meet, start, visit } from './support/game.ts';

const personIn = (view: CaseView, id: Id) => view.suspects.find(person => person.id === id)!;
const shown = (ways: Way[]) => ways.map(way => ('id' in way ? `${way.to} ${way.id}` : way.to)).join(', ');
/** As the screen gets it: the moments layer adds a name of its own, and what was done. */
const played = (outcome: ActionOutcome): Outcome => ({ id: '1', action: ask('tp_01'), ...outcome });

console.log('where to go from somebody who has been asked everything');
{
  const game = new Game().all(...start, visit('sc_1'), meet('ch_a'), ask('tp_01'), ask('tp_02'));
  const ways = (id: Id, unseen: Id[] = []) => shown(waysOn(game.view(), personIn(game.view(), id), unseen));
  check('to whoever has not been met, and to a place with something left in it', ways('ch_a') === 'person ch_b, scene sc_1', ways('ch_a'));
  const advice = (view: CaseView, id: Id) => adviceOn(view, personIn(view, id));
  const early = new Game().all(...start, meet('ch_a')).view();
  check('with empty hands, somebody has to find something first', advice(early, 'ch_a').includes('先找些东西'), advice(early, 'ch_a'));
  check('a sentence on record can be held against them', advice(game.view(), 'ch_a').includes('当面对质') && !advice(game.view(), 'ch_b').includes('当面对质'), advice(game.view(), 'ch_b'));

  game.all(...['hs_101', 'hs_102', 'hs_103'].map(inspect), visit('sc_2'), ...['hs_201', 'hs_202', 'hs_203'].map(inspect), meet('ch_b'), meet('ch_c'), ...['tp_04', 'tp_05', 'tp_06', 'tp_07'].map(ask));
  check('to the board, if there is nobody and nothing else', !game.view().canAdvance && ways('ch_a') === 'board', ways('ch_a'));
  check('news of somebody comes first', ways('ch_a', ['ch_c']) === 'person ch_c', ways('ch_a', ['ch_c']));
  check('but not of the one who is standing there', ways('ch_c', ['ch_c']) === 'board', ways('ch_c', ['ch_c']));

  const done = new Game().all(...ACT1), view = done.view(), person = personIn(view, 'ch_a');
  check('onwards, as soon as the act is through', view.canAdvance && waysOn(view, person, [])[0].to === 'map', shown(waysOn(view, person, [])));
  check('and the note says so', adviceOn(view, person).includes('往下走'), adviceOn(view, person));
  check('what is left to see is still there to choose', shown(waysOn(view, person, [])).includes('scene '), shown(waysOn(view, person, [])));

  const second = done.all(...ACT2.slice(0, 2)).view();
  check('not into the next act before that has been looked into', !second.canAdvance && !shown(waysOn(second, personIn(second, 'ch_a'), [])).includes('map'));
}

console.log('a card that did not fit');
{
  const game = new Game().all(...start, visit('sc_1'), inspect('hs_101'), inspect('hs_102'), meet('ch_a'), ask('tp_01'), ask('tp_02'));
  const before = game.view().credibility, miss = game.do(confront('ch_a', 'st_01', 'ev_01')), view = game.view(), person = personIn(view, 'ch_a');
  check('costs a mark', miss.effect === 'credibility_lost' && view.credibility === before - 1);
  check('is marked at the sentence it was held against', triedOn(person, 'st_01').wrong.join() === 'ev_01', JSON.stringify(triedOn(person, 'st_01')));
  check('and at no other', !triedOn(person, 'st_02').wrong.length && !triedOn(person, undefined).wrong.length);
  check('and the sentence can be tried again', !limitsOf(view, person).confront && !limitsOf(view, person).break);

  game.all(confront('ch_a', 'st_01', 'st_02'), confront('ch_a', 'st_02', 'ev_01'));
  let left = game.view();
  for (const card of ['ev_02', 'st_01']) if (left.credibility) left = game.all(confront('ch_a', 'st_02', card)).view();
  check('nobody listens any more without credibility', left.credibility === 0 && limitsOf(left, personIn(left, 'ch_a')).confront !== undefined, String(left.credibility));
}

console.log('what is written on the page');
{
  const game = new Game().all(...start, visit('sc_1'), inspect('hs_101'), inspect('hs_102'), meet('ch_a'));
  const answer = game.do(ask('tp_01')), written = exchangeOf(played(answer), 'ch_a');
  check('the question goes into the small print', written.asked.length === 1 && written.asked[0].speaker === 'detective' && written.lines.every(({ speaker }) => speaker !== 'detective'));
  check('one of the lines goes on record', written.lines.filter(({ records }) => records === 'st_01').length === 1, JSON.stringify(written.lines.map(({ records }) => records)));
  check('and is not filed a second time', !restOf(played(answer), written).gained.some(({ id }) => id === 'st_01'));
  check('nor sealed again when the question is repeated', !exchangeOf(played(game.do(ask('tp_01'))), 'ch_a').lines.some(({ records }) => records));

  const view = game.view(), lines = linesOf(view, 'ch_a');
  check('the record knows which line it was', lines.filter(({ records }) => records === 'st_01').length >= 1);
  check('nothing on it is news to whoever asked', !hasNews(view, 'ch_a', lines) && !hasNews(view, 'ch_a', []));

  check('nobody is shaken before a lie is broken', shockOf(view, 'ch_a') === undefined);
  const broken = game.do(confront('ch_a', 'st_01', 'ev_02'));
  check('and it hits when it is', broken.effect === 'breakthrough' && shockOf(game.view(), 'ch_a')?.left === 3);
  const shock = shockOf(game.view(), 'ch_a')!, next = { ...exchangeOf(played(game.do(ask('tp_02'))), 'ch_a'), shock };
  check('a calm answer after that is not given with a calm face', faceAt(next, 0, 'ch_a') === shock.face, String(faceAt(next, 0, 'ch_a')));
}

finish();
