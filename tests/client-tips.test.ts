// lib/client/tips.ts: which reminders this device has shown.
// Run: node --experimental-strip-types tests/client-tips.test.ts

import { storage } from './client-browser.ts';

import { check, finish } from './support/check.ts';

storage.setItem('mm:tips', '["first_scene"]');
const { forgetTold, noteTold, wasTold } = await import('../lib/client/tips.ts');

check('what an earlier visit has shown is known', wasTold('first_scene') && !wasTold('first_evidence'));
noteTold('first_evidence');
noteTold('first_evidence');
check('and what this one shows is kept once', wasTold('first_evidence') && storage.getItem('mm:tips') === '["first_scene","first_evidence"]', storage.getItem('mm:tips') ?? '');
forgetTold();
check('until the player wants to hear it all again', !wasTold('first_scene') && storage.getItem('mm:tips') === '[]');

storage.broken = true;
noteTold('showdown');
check('without storage it is known until the page is closed', wasTold('showdown'));

finish();
