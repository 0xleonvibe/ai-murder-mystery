// components/case/showdown/duel.ts: what lies on the table when answers, views and teammates arrive in any order.
// Run: node --experimental-strip-types tests/case-duel.test.ts

import type { ActionOutcome, ShowdownView } from '@/types/case';

import { catchUp, clear, settle, type Duel, type Throw } from '../components/case/showdown/duel.ts';
import { check, finish } from './support/check.ts';

const line = (text: string) => ({ speaker: 'ch_b', text });
/** The view of a duel in this round. `said`: the opening, and one line for every rebuttal that was torn. */
const at = (round: number, misses = 0): ShowdownView => ({
  opponentId: 'ch_b', roundId: `sd_${round}`, round, totalRounds: 3, rebuttal: [line('……')], prompt: '', misses, lives: 3,
  said: Array.from({ length: round }, (_, i) => line(`${i}`)),
});
const outcome = (result: ActionOutcome['result']): ActionOutcome => ({ result, lines: [line('')], gained: [], unlockedScenes: [] });

/** The first round is on the table. */
const laid: Duel = catchUp({ round: null, misses: 0, known: 1, news: null, thrown: null, ripping: false, torn: null }, at(1));
const thrown: Duel = { ...laid, thrown: { fate: 'lying' } as Throw };
const gone = (duel: Duel): Duel => ({ ...duel, thrown: null });
const heard = (duel: Duel): Duel => ({ ...duel, news: null });
/** As much as fits: which round lies there, and what is happening to it. */
const table = ({ round, misses, ripping, news, thrown: card }: Duel) => [round?.roundId, misses, ripping && 'ripping', news?.id, card?.fate].filter(part => part !== undefined && part !== false).join(' ');

console.log('a mistake');
{
  check('nothing changes on the table while a card lies there', table(catchUp(thrown, at(1, 1))) === 'sd_1 0 lying');
  const missed = settle(thrown, outcome('miss'), at(1, 1));
  check('a mistake the view had already is counted once', table(missed) === 'sd_1 1 knocked' && table(catchUp(gone(missed), at(1, 1))) === 'sd_1 1');
  check('and together with those of the others', table(settle(thrown, outcome('miss'), at(1, 2))) === 'sd_1 2 knocked');
  const last = catchUp(laid, at(1, 2));
  check('the one that ends the duel is in no view of it', table(settle({ ...last, thrown: thrown.thrown }, outcome('miss'), at(1, 2))) === 'sd_1 3 knocked');
}

console.log('the right card');
{
  check('the table does not go on to the next round under a card', table(catchUp(thrown, at(2))) === 'sd_1 0 lying');
  const hit = settle(thrown, outcome('ok'), at(2));
  check('a late answer tears what the card lies on', table(hit) === 'sd_1 0 ripping holding');
  check('once, and then comes the next round', table(catchUp(clear(hit), at(2))) === 'sd_2 0');
}

console.log('a teammate');
{
  const beaten = catchUp(laid, at(2));
  check('who has the right card tears it for everybody', table(beaten) === 'sd_1 0 ripping' && catchUp(beaten, at(2)) === beaten);
  const told = catchUp(clear(beaten), at(2));
  check('then what they brought out is heard', table(told) === 'sd_1 0 said-1' && table(catchUp(heard(told), at(2))) === 'sd_2 0');

  const late = settle(thrown, { ...outcome('noop'), lines: [] }, at(2));
  check('who was faster leaves the own card to be put away', table(late) === 'sd_1 0 back' && table(catchUp(gone(late), at(2))) === 'sd_1 0 ripping');
  check('no answer does the same', table(settle(thrown, null, at(1))) === 'sd_1 0 back');

  const both = catchUp(clear(settle(thrown, outcome('ok'), at(3))), at(3));
  check('who has torn the next one in the meantime is heard as well', table(both) === 'sd_1 0 said-2' && table(catchUp(heard(both), at(3))) === 'sd_3 0');
}

finish();
