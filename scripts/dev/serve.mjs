// Runs this app next to others: own port, own build folder, own database.
//
//   node scripts/dev/serve.mjs w3              start (dev) and return once it answers
//   node scripts/dev/serve.mjs w3 --prod       build first, then `next start`
//   node scripts/dev/serve.mjs w3 --of w8      `next start` on what w8 has built: no waiting, a tenth of the memory. Who
//                                              builds w8 again pulls the rug from under w3
//   node scripts/dev/serve.mjs w3 --stop       stop it again
//   node scripts/dev/serve.mjs w3 KEY=VALUE…   extra environment variables
//
// wN → http://localhost:41NN, build folder .next-wN, database and log in .asset-runs/dev/. A slot that runs already is
// stopped and started again.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { addressOf, isSlot, portOf } from './slots.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const WINDOWS = process.platform === 'win32';
const [name, ...rest] = process.argv.slice(2);
// Whatever it does not know must not be passed over: a slip in MM_WORDLESS=1 puts the solution on the screen.
const unknown = rest.find((word, i) => !['--prod', '--of', '--stop'].includes(word) && !/^[A-Z][A-Z0-9_]*=/.test(word) && rest[i - 1] !== '--of');
if (unknown) console.error(`not understood: ${unknown}`);
if (!isSlot(name) || unknown) {
  console.error('usage: serve.mjs w1…w20 [--prod|--of wN|--stop] [KEY=VALUE…]');
  process.exit(2);
}
const port = portOf(name);
const dir = path.join(ROOT, '.asset-runs/dev');
const logFile = path.join(dir, `${name}.log`);
const next = path.join(ROOT, 'node_modules/next/dist/bin/next');
const mark = path.join(dir, name);
fs.mkdirSync(dir, { recursive: true });

const run = (command, ...args) => spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1e8 }).stdout;

/**
 * The server of this slot, found by how it was started. A pid file would outlive its process and then name somebody
 * else's, and after two starts at once it names the one that failed.
 */
function runningServers() {
  if (WINDOWS) {
    return run('powershell', '-NoProfile', '-Command', `Get-CimInstance Win32_Process | Where-Object CommandLine -like '*${next}* -p ${port}' | ForEach-Object ProcessId`).split(/\s+/).filter(Boolean);
  }
  // Here a server gives itself another name, but the variables it was started with stay in the list.
  return run('ps', 'axeww', '-o', 'pid=,command=').split('\n').filter(line => `${line} `.includes(` MM_SLOT=${mark} `)).map(line => line.trim().split(' ')[0]);
}

function kill(pid) {
  if (WINDOWS) run('taskkill', '/PID', pid, '/T', '/F');
  else try { process.kill(Number(pid), 'SIGKILL'); } catch { /* gone already */ }
}

const answers = () => fetch(`${addressOf(name)}/api/cases`, { signal: AbortSignal.timeout(20_000) }).then(() => true, () => false);

runningServers().forEach(kill);
if (rest.includes('--stop')) process.exit(0);
if (await answers()) {
  console.error(`port ${port} is in use by something that was not started here`);
  process.exit(1);
}

const build = rest.includes('--of') ? rest[rest.indexOf('--of') + 1] : name;
if (rest.includes('--of') && !fs.existsSync(path.join(ROOT, `.next-${build}`, 'BUILD_ID'))) {
  console.error(`${build} has built nothing yet: serve.mjs ${build} --prod`);
  process.exit(1);
}
const env = {
  ...process.env, NEXT_DIST_DIR: `.next-${build}`, DATABASE_PATH: path.join(dir, `${name}.db`), NEXT_TELEMETRY_DISABLED: '1', MM_FIXTURE_CASE: '1', MM_SLOT: mark,
  ...Object.fromEntries(rest.filter(arg => arg.includes('=')).map(arg => [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)])),
};
if (rest.includes('--prod')) {
  const built = spawnSync(process.execPath, [next, 'build'], { cwd: ROOT, env, encoding: 'utf8' });
  if (built.status !== 0) {
    console.error(`${built.stdout}\n${built.stderr}`.trim().split('\n').slice(-40).join('\n'));
    process.exit(1);
  }
}
const log = fs.openSync(logFile, 'w');
const child = spawn(process.execPath, [next, rest.includes('--of') || rest.includes('--prod') ? 'start' : 'dev', '-p', String(port)], { cwd: ROOT, env, detached: true, stdio: ['ignore', log, log], windowsHide: true });
child.unref();
const deadline = Date.now() + 90_000;
while (Date.now() < deadline && child.exitCode === null) {
  if (await answers() && child.exitCode === null) {
    console.log(`${addressOf(name)} (log: ${path.relative(ROOT, logFile)})`);
    process.exit(0);
  }
  await new Promise(resolve => setTimeout(resolve, 400));
}
console.error(fs.readFileSync(logFile, 'utf8').split('\n').slice(-30).join('\n'));
if (child.exitCode === null) kill(String(child.pid));
process.exit(1);
