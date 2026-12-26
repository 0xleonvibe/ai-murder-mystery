// lib/case-engine/assistant-lines.ts: what the assistant says is recorded beforehand, so everything they can say must be on
// the list that the recordings are made from. Run: npm test case-assistant

import type { CaseAction } from '@/types/case';

import type { Advice } from '../lib/case-engine/assistant-lines.ts';

import { ADVICE, REMARKS, assistantLines, someFit } from '../lib/case-engine/assistant-lines.ts';
import { miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';
import { ACT1, ACT2, Game, RIGHT, advised, confront, seeded, start } from './support/game.ts';

const heard = new Set<string>();

/** Plays on and writes down what the assistant says. */
function listen(game: Game, ...actions: CaseAction[]): string {
  const said = actions.flatMap(action => game.do(action).lines).filter(line => line.speaker === miniCase.assistant.id).map(line => line.text);
  said.forEach(text => heard.add(text));
  return said.join('|');
}

/** Asks for every hint there is at the moment, up to the last level. */
function askForHelp(game: Game): void {
  const { stage, deductions } = game.view();
  if (stage !== 'act1' && stage !== 'act2') return;
  const hints: CaseAction[] = [{ type: 'hint' }, ...deductions.filter(({ status }) => status !== 'solved').map(({ id }): CaseAction => ({ type: 'hint', about: id }))];
  for (const hint of hints) listen(game, hint, hint, hint);
}

console.log('Remarks:');
const early = new Game().all(...ACT1.slice(0, 17));
check('a card that comes too early', listen(early, confront('ch_c', 'st_07', 'ev_04')) === REMARKS.almost);
check('a pair that was tried before', listen(early, confront('ch_b', 'st_04', 'ev_01'), confront('ch_b', 'st_04', 'ev_01')) === REMARKS.triedPair);
check('a statement that is broken already', listen(early, confront('ch_a', 'st_01', 'ev_02'), confront('ch_a', 'st_01', 'ev_02')) === REMARKS.alreadyBroken);
check('how many cards fit a question', listen(early, { type: 'link', deductionId: 'dd_01', cardIds: ['ev_01', 'ev_02'] }) === someFit(1));
check('or that none does', listen(early, { type: 'link', deductionId: 'dd_01', cardIds: ['ev_02', 'ev_03'] }) === REMARKS.noneFit);
const missed: CaseAction = { type: 'refute', roundId: 'sd_1', cardId: 'ev_01' };
check('a card that has failed in the showdown', listen(new Game().all(...ACT1, ...ACT2, RIGHT, missed), missed) === REMARKS.triedRefutation);

console.log('Advice:');
const guided = new Game().all(...start), onward: string[] = [];
for (let steps = 0; steps < 200 && guided.state.stage !== 'accusation'; steps += 1) {
  const action = advised(guided);
  if (guided.state.stage !== 'interlude') {
    const [vague] = [1, 2, 3].map(() => listen(guided, { type: 'hint' }));
    if (action.type === 'advance') onward.push(vague);
  }
  guided.do(action);
}
check('when an act is exhausted, it names the way on', onward.join() === [REMARKS.nextAct, REMARKS.petition].join(), onward.join());
const kinds = Object.values(ADVICE).map(advise => (advise as (...names: unknown[]) => Advice)('', '', 1)[0]);
check('every kind of it was heard', kinds.every(vague => heard.has(vague)), kinds.filter(vague => !heard.has(vague)).join());

console.log('Recordings:');
for (let seed = 1; seed <= 12; seed += 1) {
  const game = new Game(miniCase, seed), random = seeded(seed * 104_729);
  game.checkInput = false;
  game.all({ type: 'begin' });
  for (let turn = 0; turn < 150; turn += 1) {
    const action = game.randomTap(random);
    if (!action) break;
    listen(game, action);
    askForHelp(game);
  }
}
const listed = new Set(assistantLines(miniCase)), missing = [...heard].filter(text => !listed.has(text));
check('are made of everything that was ever said', !missing.length, missing.join());

finish();
