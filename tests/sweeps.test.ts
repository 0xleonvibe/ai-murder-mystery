// Run: npm test sweeps

import fs from 'node:fs';
import path from 'node:path';

import { check, finish } from './support/check.ts';

const files = ['app', 'components'].flatMap(folder => fs.readdirSync(folder, { recursive: true, encoding: 'utf8' }).map(name => path.posix.join(folder, name.replaceAll('\\', '/'))));
const styles = files.filter(name => /\.(css|tsx)$/.test(name) && name !== 'app/device.css');

// See PITFALLS: where an inner element has a sideways `overscroll-behavior`, Chrome takes a sweep of the finger for "back".
const sideways = /overscroll-behavior(-x)?\s*:|\boverscroll-(x-)?(contain|none)\b/;
const wrong = styles.filter(name => sideways.test(fs.readFileSync(name, 'utf8')));
check('only the page itself says what a sideways sweep does', styles.length > 100 && !wrong.length, `${styles.length} files, ${wrong.join(' ')}`);

finish();
