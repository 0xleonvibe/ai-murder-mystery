// lib/client/unseen.ts: what is marked as new, and what counts as seen.
// Run: node --experimental-strip-types tests/client-unseen.test.ts

import { storage } from './client-browser.ts';

import { readPlace } from '../lib/client/back-stack.ts';
import { keepTab } from '../lib/client/file-tab.ts';
import { follow, unseenIn, useSeen } from '../lib/client/unseen.ts';
import { check, finish } from './support/check.ts';
import { ACT1, Game, ask, confront, inspect, meet, start, visit } from './support/game.ts';

const game = new Game();
let view = game.view();
let place = '';
/** The game takes everything for the doing of 'p1'. */
let self = 'p1';
/** The player goes somewhere, or stays while the room changes. */
function now(hash = place, roomId = 'r1'): Record<'map' | 'talk' | 'file' | 'board', string> {
  place = hash;
  view = { ...game.view(), roomId, detectives: [{ publicId: self, name: '沈砚', isHost: true, isSelf: true, connected: true }] };
  follow(readPlace(place), view);
  const { map, talk, file, board } = unseenIn(view, useSeen.getState().marks);
  return { map: map.join(' '), talk: talk.join(' '), file: file.join(' '), board: board.join(' ') };
}
/** Nothing is ever new there. */
const ELSEWHERE = '#s=help';

console.log('the first investigation');
{
  now();
  check('nothing is noted before it begins', useSeen.getState().roomId === '');
  game.all(...start);
  check('what is there from the start is no news', !Object.values(now()).join(''));

  game.do(visit('sc_1'));
  check('to have been let in is news', now(ELSEWHERE).map === 'sc_1', now().map);
  now('#s=scene&id=sc_1');
  game.do(inspect('hs_101'));
  check('a find is new in the file', now().file === 'ev_01', now().file);
  check('leaving a place means having seen it', now(ELSEWHERE).map === '', now().map);
  check('looking into the file does not remove the mark yet', now('#s=file').file === 'ev_01');
  check('leaving the file does', now(ELSEWHERE).file === '');

  game.do(meet('ch_a'));
  check('somebody has met a person: topics are new there', now().talk === 'ch_a');
  now('#s=talk');
  check('seeing the list of people is not enough', now(ELSEWHERE).talk === 'ch_a');
  now('#s=person&id=ch_a');
  check('a visit is', now(ELSEWHERE).talk === '');
}

console.log('cards');
{
  now('#s=scene&id=sc_1');
  game.do(inspect('hs_102'));
  now('#s=scene&id=sc_1&l=found:ev_02');
  check('to have found something is not to have looked at it', now('#s=scene&id=sc_1').file === 'ev_02', now().file);
  check('it stays marked while it is in the hand', now('#s=scene&id=sc_1&l=found:ev_02&l=card:ev_02').file === 'ev_02');
  check('and not after that, wherever it was', now('#s=scene&id=sc_1&l=found:ev_02').file === '', now().file);

  game.all(visit('sc_2'), inspect('hs_201'), inspect('hs_202'));
  now('#s=scene&id=sc_2');
  now('#s=file&tab=evidence');
  now('#s=file&tab=evidence&id=ev_03');
  check('on the wall it is the same', now('#s=file&tab=evidence').file === 'ev_04', now().file);

  self = 'p2';
  game.all(ask('tp_01'), ask('tp_02'));
  check('what somebody has told a partner is new', now().file === 'ev_04 st_01 st_02', now().file);
  check('leaving the evidence does not count for the statements', now('#s=file&tab=statements').file === 'st_01 st_02', now().file);
  check('leaving those does', now('#s=file&tab=people').file === '', now().file);
  self = 'p1';
  game.all(meet('ch_b'), ask('tp_04'), ask('tp_05'));
  check('what this player has been told is not', now(ELSEWHERE).file === '' && view.statements.length === 4, now().file);

  keepTab('statements');
  self = 'p2';
  game.all(meet('ch_c'), ask('tp_06'));
  now('#s=file');
  check('without a tab the file opens where it was closed', now(ELSEWHERE).file === '' && view.statements.length === 5, now().file);
  self = 'p1';
}

console.log('places');
{
  game.do(confront('ch_a', 'st_01', 'ev_02'));
  check('a place that has opened is news', now().map === 'sc_3', now().map);
  game.do(visit('sc_3'));
  now('#s=scene&id=sc_3');
  check('until somebody has been there, whether they came by the map or not', now(ELSEWHERE).map === '', now().map);

  for (const action of ACT1) if (action.type !== 'begin' && action.type !== 'advance') game.try(action);
  const open = now().map;
  check('that the way on is open is news as well', view.canAdvance && open === 'onward:act1', open);
  check('told by the map', now('#s=map').map === open);
  check('once', now(ELSEWHERE).map === '', now().map);
}

console.log('questions');
{
  check('a question is new on the board, with its proof and its answer once more', now().board === 'dd_01 dd_02', now().board);
  now('#s=board');
  check('and seen after a visit', now(ELSEWHERE).board === '');
}

console.log('rooms');
{
  const marks = useSeen.getState().marks.size;
  now('', 'r2');
  check('another room starts afresh', useSeen.getState().roomId === 'r2' && useSeen.getState().marks.size < marks);
  now('', 'r1');
  check('the first one is remembered', useSeen.getState().marks.size === marks);

  storage.broken = true;
  check('a room can be opened without storage', now('#s=file&tab=evidence', 'r3').file.startsWith('ev_01'), now().file);
  check('and seen things are known until the page is closed', !now(ELSEWHERE).file.includes('ev_'), now().file);
  storage.broken = false;
  storage.setItem('mm:seen:r4', '{"damaged":');
  check('a damaged record does no harm', now('', 'r4').file !== '');
}

finish();
