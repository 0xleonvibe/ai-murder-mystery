// The last test of a build: whole games of every case, in both modes, in both browser engines, at the sizes of tablets and
// phones, several at a time. Every line of RUNS is one call of play.mjs or classic.mjs.
//
//   node scripts/dev/serve.mjs w13 --prod MM_WORDLESS=1 MM_FAKE_LLM=slow
//   node scripts/e2e/matrix.mjs w13 [--at-once 4] [--only storm] [--again]
//
// What has passed is not played again unless with --again, so it can be interrupted. What has failed is played once more at
// the end, one at a time: a machine that is too busy makes a player late. Everything the players say is in
// .asset-runs/dev/matrix/, one file for each run. Ends with 1 if something has failed twice.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const SHORT = 'wrong,reload,back,shelf,aside,large', SHORT_CLASSIC = 'aside,reload,back,large';
/** Script, case, engine, size, parts. The long ones first. */
const RUNS = [
  ['play', 'storm-mansion', 'webkit', 'ipad-v'],
  ['play', 'tang-magistrate', 'chrome', 'phone-tab'],
  ['play', 'shanghai-room', 'webkit', 'iphone-tab'],
  ['play', 'tutorial-case', 'chrome', 'phone-v'],
  ['classic', 'storm-mansion', 'chrome', 'phone-tab'],
  ['classic', 'tang-magistrate', 'webkit', 'ipad-tab'],
  ['classic', 'shanghai-room', 'chrome', 'ipad-v'],
  ['classic', 'mini-case', 'webkit', 'iphone-tab'],
  ['play', 'mini-case', 'chrome', 'ipad-tab'],
  ['play', 'mini-case', 'chrome', 'phone-h'],
  ['play', 'mini-case', 'webkit', 'ipad-tab'],
  ['play', 'mini-case', 'webkit', 'iphone-tab'],
  ['play', 'mini-case', 'chrome', 'phone-tab', SHORT],
  ['play', 'mini-case', 'webkit', 'ipad-tab', SHORT],
  ['classic', 'mini-case', 'chrome', 'phone-tab', SHORT_CLASSIC],
  ['classic', 'mini-case', 'webkit', 'ipad-tab', SHORT_CLASSIC],
];
/** WebKit draws without a graphics card outside of an iPad, and takes several processors for it. */
const MOST_WEBKITS = 2;

const { values, positionals: [slot = ''] } = parseArgs({
  allowPositionals: true,
  options: { 'at-once': { type: 'string', default: '4' }, only: { type: 'string', default: '' }, again: { type: 'boolean', default: false } },
});
if (!/^w\d{1,2}$/.test(slot)) {
  console.error('usage: node scripts/e2e/matrix.mjs wN [--at-once 4] [--only …] [--again]');
  process.exit(2);
}

const ROOT = path.resolve(import.meta.dirname, '../..'), LOGS = path.join(ROOT, '.asset-runs/dev/matrix');
fs.mkdirSync(LOGS, { recursive: true });
const port = 4100 + Number(slot.slice(1));
if (!await fetch(`http://localhost:${port}/api/cases`).then(({ ok }) => ok, () => false)) {
  console.error(`Nothing runs in ${slot}, see the top of this file.`);
  process.exit(2);
}

const nameOf = ([script, caseId, engine, size, parts]) => [script, caseId, engine, size, parts ? 'parts' : 'whole'].join('-');
const logOf = run => path.join(LOGS, `${nameOf(run)}.log`), passOf = run => path.join(LOGS, `${nameOf(run)}.passed`);

/** Resolves to true if the player came to the end and stumbled over nothing. */
function play(run) {
  const [script, caseId, engine, size, parts = 'whole'] = run, start = Date.now(), log = fs.openSync(logOf(run), 'w');
  const child = spawn(process.execPath, [path.join(ROOT, `scripts/e2e/${script}.mjs`), slot, caseId, '--engines', engine, '--sizes', size, '--parts', parts, '--at-once', '1'], { cwd: ROOT, stdio: ['ignore', log, log] });
  return new Promise(resolve => {
    child.on('close', code => {
      fs.closeSync(log);
      const problems = /^(\d+) different problems/m.exec(fs.readFileSync(logOf(run), 'utf8'))?.[1] ?? 'no summary,';
      if (code === 0) fs.writeFileSync(passOf(run), '');
      console.log(`${code === 0 ? '✓' : '✗'} ${nameOf(run)}: ${problems} problems, ${Math.round((Date.now() - start) / 60_000)} min`);
      resolve(code === 0);
    });
  });
}

if (values.again) for (const run of RUNS) fs.rmSync(passOf(run), { force: true });
const queue = RUNS.filter(run => nameOf(run).includes(values.only) && !fs.existsSync(passOf(run))), failed = [];
console.log(`${queue.length} of ${RUNS.length} runs`);
let webkits = 0;
await Promise.all(Array.from({ length: Number(values['at-once']) }, async () => {
  while (queue.length) {
    const next = queue.findIndex(([, , engine]) => engine !== 'webkit' || webkits < MOST_WEBKITS);
    if (next < 0) {
      await new Promise(resolve => { setTimeout(resolve, 1000); });
      continue;
    }
    const [run] = queue.splice(next, 1), isWebkit = run[2] === 'webkit';
    webkits += isWebkit;
    if (!await play(run)) failed.push(run);
    webkits -= isWebkit;
  }
}));
if (failed.length) console.log(`\nonce more, one at a time: ${failed.length}`);
const lost = [];
for (const run of failed) if (!await play(run)) lost.push(run);
console.log(lost.length ? `\nfailed twice: ${lost.map(nameOf).join(', ')}` : '\neverything has passed');
process.exitCode = lost.length ? 1 : 0;
