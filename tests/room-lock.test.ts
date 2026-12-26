// What the NPCs of a room say goes through runExclusive: one after the other, whatever becomes of each.

import { runExclusive } from '../lib/realtime/room-lock.ts';
import { check, finish } from './support/check.ts';

const heard: string[] = [];
/** Says two words with a pause in between, in which others could cut in. */
const speak = (name: string) => async (): Promise<string> => {
  heard.push(`${name}1`);
  await new Promise(resolve => setTimeout(resolve, 5));
  if (name === 'lost') throw new Error(name);
  heard.push(`${name}2`);
  return name;
};

const turns = await Promise.allSettled([runExclusive('a', speak('x')), runExclusive('a', speak('lost')), runExclusive('b', speak('other')), runExclusive('a', speak('y'))]);
check('nobody is interrupted', heard.filter(word => !word.startsWith('other')).join() === 'x1,x2,lost1,y1,y2', heard.join());
check('a room does not wait for another one', heard.indexOf('other1') === 1, heard.join());
check('everybody hears what became of their own turn', turns.map(turn => (turn.status === 'fulfilled' ? turn.value : `not ${turn.reason.message}`)).join() === 'x,not lost,other,y');
const { __roomTurnLocks: ends } = globalThis as unknown as { __roomTurnLocks: Map<string, unknown> };
check('nothing is kept of a room that has gone quiet', ends.size === 0, String(ends.size));

finish();
