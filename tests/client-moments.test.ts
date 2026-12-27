// lib/client/moments.ts: what is played, and in which order.
// Run: node --experimental-strip-types tests/client-moments.test.ts

import { browserWindow, pass, settle } from './client-browser.ts';

import type { CaseAction, CaseStage, EndingId } from '@/types/case';

import { expectLines, finishReading, follow, giveTimeToRead, hold, present, resetMoments, useMoment, wakeMoments, type Moment, type Outcome } from '../lib/client/moments.ts';
import { useSettings } from '../lib/client/settings.ts';
import { forgetTold } from '../lib/client/tips.ts';
import { check, finish } from './support/check.ts';

const confront: CaseAction = { type: 'confront', characterId: 'ch_a', statementId: 'st_01', cardId: 'ev_02' };
const outcome = (parts: Partial<Outcome> = {}): Outcome => ({ id: 'o1', action: confront, result: 'ok', lines: [], gained: [], unlockedScenes: [], ...parts });
const lines = [{ speaker: 'ch_a', text: '……' }];
const gained = [{ id: 'ev_01', kind: 'evidence' as const, title: '信', brief: '' }];
const everything = () => outcome({ lines, gained, unlockedScenes: [{ id: 'sc_3', name: '阁楼' }], effect: 'breakthrough', tip: { key: 'first_deduction', text: '试试推理板。' } });

const name = (moment: Moment | null) => (moment?.kind === 'effect' ? moment.effect : moment?.kind);
const playing = () => name(useMoment.getState().moment);
/** Ends what is playing. */
function end(): Promise<void> {
  useMoment.getState().done();
  return settle();
}
/** Ends one moment after the other, and says what they were. */
async function playAll(): Promise<string> {
  const played: (string | undefined)[] = [];
  for (await settle(); playing(); await end()) played.push(playing());
  return played.join();
}

/** A room that has moved on while the screens still show the old stage. */
const stage = { shown: 'act1' as CaseStage, now: 'act1' as CaseStage, ending: undefined as EndingId | undefined, isEarly: false, swaps: 0 };
const stageChange = () => (stage.shown === stage.now ? null : {
  from: stage.shown, to: stage.now, ending: stage.ending, leader: '沈砚', isEarly: stage.isEarly,
  swap: () => { if (stage.shown !== stage.now) stage.swaps += 1; stage.shown = stage.now; },
});
function moveTo(now: CaseStage, ending?: EndingId): void {
  Object.assign(stage, { now, ending });
  wakeMoments();
}
resetMoments(stageChange);

console.log('order');
{
  const full = everything();
  let over = false;
  void present(full).then(() => { over = true; });
  const effect = 'lines,breakthrough,cards,scenes,tip';
  check('lines, effect, cards, places, tip', await playAll() === effect);
  await settle();
  check('then the screen goes on', over);

  void present(full);
  check('a tip is played once on this device', await playAll() === effect.replace(',tip', ''));
  forgetTold();
  void present(full, { skipLines: true });
  check('lines the screen has played itself are left out', await playAll() === effect.replace('lines,', ''));
  forgetTold();
  useSettings.setState({ tips: false });
  void present(full);
  check('no tips for players who do not want any', await playAll() === effect.replace(',tip', ''));
  useSettings.setState({ tips: true });

  await present(null);
  await present(outcome());
  check('nothing to play is over at once', playing() === undefined);

  const order: string[] = [];
  void present(everything()).then(() => order.push('first'));
  void present(outcome({ lines })).then(() => order.push('second'));
  check('outcomes wait for each other', await playAll() === `${effect},lines`);
  await settle();
  check('and end in the same order', order.join() === 'first,second');
}

console.log('effects');
{
  const effectOf = (action: CaseAction, parts: Partial<Outcome>) => {
    void present(outcome({ ...parts, action }));
    return playAll();
  };
  const link: CaseAction = { type: 'link', deductionId: 'dd_01', cardIds: ['ev_01', 'st_02'] };
  check('a wrong proof is a mistake', await effectOf(link, { result: 'miss', hits: 1 }) === 'miss');
  check('a card that means nothing to somebody is not', await effectOf({ type: 'show', characterId: 'ch_b', cardId: 'ev_01' }, { result: 'miss' }) === '');
  check('nor is one that is almost right', await effectOf(confront, { result: 'miss', lines }) === 'lines');
  check('a wrong confrontation costs credibility', await effectOf(confront, { result: 'miss', lines, effect: 'credibility_lost' }) === 'lines,credibility_lost');
  check('a hint is only its line', await effectOf({ type: 'hint' }, { lines, effect: 'hint' }) === 'lines');

  void present(outcome({ effect: 'linked', action: link }));
  const { moment } = useMoment.getState();
  check('an effect names the action behind it', moment?.kind === 'effect' && moment.action === link);
  await playAll();
}

console.log('ending and skipping');
{
  void present(outcome({ lines, gained }));
  const { done } = useMoment.getState();
  done();
  done();
  check('an animation that reports its end twice ends only itself', playing() === 'cards');
  await playAll();

  let over = false;
  void present(everything()).then(() => { over = true; });
  moveTo('interlude');
  useMoment.getState().skip();
  await settle();
  check('skipping drops the rest, but not the change of stage', over && playing() === 'stage' && stage.shown === 'act1');
  useMoment.getState().skip();
  check('which happens even when it is skipped', playing() === undefined && stage.shown === 'interlude');
}

console.log('stages');
{
  stage.swaps = 0;
  void present(outcome({ lines }));
  moveTo('act2');
  check('a step of somebody else waits for the lines', playing() === 'lines');
  await end();
  const { moment } = useMoment.getState();
  check('then it is played', moment?.kind === 'stage' && moment.from === 'interlude' && moment.to === 'act2');
  wakeMoments();
  check('and not started again meanwhile', useMoment.getState().moment === moment);
  if (moment?.kind === 'stage') moment.swap();
  await end();
  check('the screens change once', stage.swaps === 1 && playing() === undefined);

  moveTo('accusation');
  void present(outcome({ lines, gained, effect: 'stage' }));
  check('what a new stage brings comes after it', await playAll() === 'stage,lines,cards');

  // The reply to an own action shows that somebody else has moved the case on in the meantime.
  expectLines('o1');
  moveTo('act2');
  check('the stage waits for lines that have not been presented yet', playing() === undefined && stage.shown === 'accusation');
  forgetTold();
  void present({ ...everything() }, { skipLines: true });
  check('and for everything else the action brought', await playAll() === 'breakthrough,cards,scenes,tip,stage');

  moveTo('epilogue', 'wrong');
  check('an ending brought about by a teammate needs no last words', await playAll() === 'ending');
  moveTo('accusation');
  await playAll();
  expectLines('o1');
  moveTo('epilogue', 'cold');
  check('the own ending waits for them', playing() === undefined);
  void present(outcome({ action: { type: 'refute', roundId: 'rd_1', cardId: 'ev_01' }, result: 'miss', lines, effect: 'credibility_lost' }));
  check('and comes last', await playAll() === 'lines,credibility_lost,ending');

  moveTo('accusation');
  await playAll();
  moveTo('epilogue', 'wrong');
  void present(outcome({ action: { type: 'accuse', culpritId: 'ch_b', methodId: 'm1', motiveId: 'w1' }, lines, effect: 'stage' }));
  check('what the wrong person answers is left to the epilogue', await playAll() === 'ending');
}

console.log('a stage in the middle of something');
{
  Object.assign(stage, { shown: 'act1', now: 'act1', ending: undefined });
  void present(outcome({ lines, gained }));
  void present(outcome({ id: 'o2', lines }));
  moveTo('interlude');
  check('it does not come between two outcomes', await playAll() === 'lines,cards,lines,stage');

  expectLines('o1');
  expectLines('o2');
  moveTo('act2');
  void present(outcome({ lines, gained }));
  check('nor before the second one is there', await playAll() === 'lines,cards' && useMoment.getState().unheard);
  void present(outcome({ id: 'o2', lines }));
  check('but after it', await playAll() === 'lines,stage' && !useMoment.getState().unheard);

  void present(outcome({ effect: 'breakthrough' })).then(() => present(outcome({ id: 'o2', lines })));
  moveTo('accusation');
  check('whoever has waited for one part can add another', await playAll() === 'breakthrough,lines,stage');

  giveTimeToRead('那天晚上我一直在家。');
  moveTo('act2');
  check('an improvised answer can be read', playing() === undefined);
  await pass(3000);
  check('for as long as it takes', playing() === undefined);
  await pass(300);
  check('and not longer', await playAll() === 'stage');
  giveTimeToRead('那天晚上我一直在家。');
  moveTo('accusation');
  finishReading();
  check('unless the player goes on earlier', await playAll() === 'stage');

  stage.isEarly = true;
  moveTo('interlude');
  check('what is under way may bring more lines', playing() === undefined);
  stage.isEarly = false;
  wakeMoments();
  check('when it is answered the stage changes', await playAll() === 'stage');

  stage.isEarly = true;
  giveTimeToRead('那天晚上我一直在家。');
  moveTo('act2');
  void present(outcome({ lines, effect: 'stage' }));
  check('a stage the player opens waits for nothing', await playAll() === 'stage,lines');
  stage.isEarly = false;
  finishReading();
}

console.log('a player in the middle of something');
{
  const { getState } = useMoment;
  Object.assign(stage, { shown: 'prologue', now: 'prologue' });
  const letGo = hold();
  check('with nobody ahead there is nothing to follow', !follow() && getState().held === null);
  moveTo('act1');
  await settle();
  check('the cutscene may be watched to its end', playing() === undefined && stage.shown === 'prologue');
  check('and it is known who has gone on, and where to', getState().held?.leader === '沈砚' && getState().held?.to === 'act1');
  letGo();
  check('then everybody else is followed', await playAll() === 'stage' && stage.shown === 'act1' && getState().held === null);

  const another = hold();
  moveTo('interlude');
  check('or as soon as the player wants to', follow() && await playAll() === 'stage' && getState().held === null);
  another();
  check('which is said once', !follow() && await playAll() === '');

  const first = hold();
  moveTo('act2');
  first();
  const second = hold();
  await settle();
  check('one more letter in the same question does not let go', playing() === undefined && getState().held?.to === 'act2');
  expectLines('o1');
  wakeMoments();
  check('while something is still to be told nobody is called away', getState().held === null);
  void present(outcome({ lines }), { skipLines: true });
  await settle();
  check('but afterwards', getState().held?.to === 'act2');
  stage.now = 'interlude';
  wakeMoments();
  check('nor when the others have come back', getState().held === null);
  second();

  const left = hold();
  moveTo('act2');
  await pass(60_000);
  browserWindow.dispatchEvent(new Event('pointerdown'));
  await pass(60_000);
  wakeMoments();
  check('whoever still turns the pages is waited for', getState().held?.to === 'act2');
  await pass(31_000);
  check('but not a screen nobody has touched for a minute and a half', await playAll() === 'stage' && stage.shown === 'act2' && getState().held === null);
  left();
  moveTo('interlude');
  await playAll();

  const own = hold();
  moveTo('act2');
  void present(outcome({ lines, effect: 'stage' }));
  check('a stage the player opens does not wait for it', await playAll() === 'stage,lines');
  own();
}

console.log('leaving');
{
  let released = 0;
  void present(everything()).then(() => { released += 1; });
  void present(everything()).then(() => { released += 1; });
  resetMoments(null);
  await settle();
  check('leaving the room clears the queue and holds nobody', playing() === undefined && released === 2);
}

finish();
