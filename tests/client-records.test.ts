// lib/client/records.ts: the best rank of a case outlives the room it was reached in.
// Run: node --experimental-strip-types tests/client-records.test.ts

import { storage } from './client-browser.ts';

import { keepRecord } from '../lib/client/records.ts';
import { check, finish } from './support/check.ts';

check('nothing before the first case is closed', keepRecord('storm') === undefined && storage.getItem('mm-records') === null);
check('the first rank is the best', keepRecord('storm', 'B') === 'B');
check('a worse one changes nothing', keepRecord('storm', 'C') === 'B');
check('a better one replaces it', keepRecord('storm', 'S') === 'S');
check('it stays when the room is gone', keepRecord('storm') === 'S');
check('every case has its own', keepRecord('tang') === undefined && keepRecord('tang', 'C') === 'C' && keepRecord('storm') === 'S');

for (const [what, text] of [['damaged', '{"storm":'], ['strange', '{"storm":"Z"}'], ['foreign', '"S"']]) {
  storage.setItem('mm-records', text);
  check(`a ${what} note counts as none`, keepRecord('storm') === undefined);
  check(`and a ${what} note is replaced`, keepRecord('storm', 'A') === 'A' && keepRecord('storm') === 'A');
}

storage.broken = true;
check('without storage the server has the only word', keepRecord('storm', 'B') === 'B' && keepRecord('storm') === undefined);
finish();
