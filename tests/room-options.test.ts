// Explanations, methods and motives in a room: neither their names nor their order tell which of them is right, and the
// ids of the case file, which would, are not even understood. Run: npm test room-options

import { codeOf, newRequestId, playAll } from './room-setup.ts';

import type { CaseAction, CaseView } from '@/types/case';
import type { Room } from '@/types/game';

import * as rooms from '../lib/cases/room-case.ts';
import { sitDown } from '../lib/room/seats.ts';
import { getRoom } from '../lib/store/rooms.ts';
import { miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';
import { ACT1, ACT2, RIGHT } from './support/game.ts';

const { openCaseRoom, playAction, viewCaseRoom } = rooms;
const { deductions: [question], solution } = miniCase;

/** A new room in which the next thing to do is the first action of this kind. */
function roomBefore(type: CaseAction['type']): Room {
  const room = openCaseRoom(miniCase.id, '甲'), actions = [...ACT1, ...ACT2, RIGHT];
  playAll(rooms, room, room.hostPlayerId, actions.slice(0, actions.findIndex(action => action.type === type)));
  return room;
}
const viewOf = (room: Room, playerId = room.hostPlayerId): CaseView => viewCaseRoom(room.id, playerId)!;
const explanations = (room: Room, playerId?: string) => viewOf(room, playerId).deductions.find(({ id }) => id === question.id)!.options!;
const play = (room: Room, action: CaseAction) => playAction(room.id, room.hostPlayerId, { requestId: newRequestId(), action });
const tried = (room: Room, action: CaseAction): string => codeOf(() => play(room, action));
const namesOf = (options: { id: string }[]): string[] => options.map(({ id }) => id);
const isName = (text: string): boolean => /^[0-9a-f]{12}$/.test(text);

console.log('Explanations:');
{
  const [room, other] = [roomBefore('conclude'), roomBefore('conclude')];
  const [names, theirs, letters] = [explanations(room), explanations(other), question.options].map(namesOf);
  check('they have names of their own', names.length === letters.length && names.every(isName), names.join());
  check('and different ones in every room', !names.some(name => theirs.includes(name)));
  const partner = sitDown(room.id, '乙').player.id;
  check('every player sees the same ones in the same order', namesOf(explanations(room, partner)).join() === names.join());
  const orders = new Set(Array.from({ length: 12 }, () => explanations(roomBefore('conclude')).map(({ text }) => text).join()));
  check('the order is another one elsewhere', orders.size > 2, `${orders.size} orders in 12 rooms`);

  const pick = (optionId: string): CaseAction => ({ type: 'conclude', deductionId: question.id, optionId });
  const { rev } = viewOf(room);
  const answers = [...letters, ...theirs].map(name => tried(room, pick(name)));
  check('neither the letters of the file nor the names of another room are understood', answers.every(code => code === 'bad_request') && viewOf(room).rev === rev, answers.join());

  const wrong = question.options.find(({ correct }) => !correct)!;
  const name = explanations(room).find(({ text }) => text === wrong.text)!.id;
  check('a wrong one can be picked', tried(room, pick(name)) === 'ok');
  check('it is crossed out and stays where it is', explanations(room).map(option => (option.wrong ? '×' : option.id)).join() === names.join().replace(name, '×'));
  check('what is stored is its letter', getRoom(room.id)!.caseState!.tried.includes(`${question.id}:${wrong.id}`));
}

console.log('The report:');
{
  const room = roomBefore('accuse');
  const { methods, motives } = viewOf(room).accusationForm!;
  const names = namesOf([...methods, ...motives]);
  check('no two of the methods and motives share a name', names.every(isName) && new Set(names).size === solution.methods.length + solution.motives.length, names.join());
  const accuse = (methodId: string, motiveId: string): CaseAction => ({ type: 'accuse', culpritId: solution.culpritId, methodId, motiveId });
  const [method, motive] = [methods[0], motives[0]];
  check('the letters of the file are not understood', tried(room, RIGHT) === 'bad_request');
  check('nor is a motive where a method belongs', tried(room, accuse(motive.id, method.id)) === 'bad_request' && viewOf(room).stage === 'accusation');
  check('the names are', tried(room, accuse(method.id, motive.id)) === 'ok' && viewOf(room).stage === 'showdown');
  const { accusation } = getRoom(room.id)!.caseState!;
  check('what is stored are the letters', solution.methods.find(({ id }) => id === accusation?.methodId)?.text === method.text && solution.motives.find(({ id }) => id === accusation?.motiveId)?.text === motive.text);
  check('the same report once more changes nothing', play(room, accuse(method.id, motive.id)).outcome.result === 'noop');
}

finish();
