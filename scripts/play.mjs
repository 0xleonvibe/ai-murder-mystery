// Starts the game for people rather than for development: builds first when something has changed since the last time,
// then shows the address that tablets and phones on the same network can open, with a QR code.
//
//   npm run play               → port 3000
//   npm run play -- --port 80

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { parseArgs, parseEnv, styleText } from 'node:util';

import { homeOrigins } from '../lib/room/home-network.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const next = path.join(ROOT, 'node_modules/next/dist/bin/next');
const { values } = parseArgs({ options: { port: { type: 'string', default: process.env.PORT ?? '3000' } } });
const port = Number(values.port);

function giveUp(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

/** Windows lets two programs share a port as long as one says "any address" and the other names one, so all are tried. */
async function isFree() {
  for (const host of ['::', '0.0.0.0', '127.0.0.1', '::1']) {
    const problem = await new Promise(resolve => {
      const probe = net.createServer().once('error', error => resolve(error.code)).listen(port, host, () => probe.close(() => resolve(undefined)));
    });
    if (problem === 'EADDRINUSE' || problem === 'EACCES') return false;
  }
  return true;
}

if (!(port > 0 && port < 65536)) giveUp(`端口要写成数字，比如 3001，不能是「${values.port}」。`);
if (!fs.existsSync(next)) giveUp('还没有安装。先运行 npm install，装完再来一次。');
const { renderUnicodeCompact } = await import('uqr');
if (!await isFree()) giveUp(`端口 ${port} 用不了，多半是上一次的游戏还开着，也可能是别的程序占着。\n关掉它，或者换一个端口：npm run play -- --port ${Math.max(port, 3000) + 1}`);

// ───────────────────────── build ─────────────────────────

/** Not all of `data`: the database lies there too, and it changes with every game. */
const SOURCES = ['app', 'components', 'lib', 'types', 'data/assets', 'data/cases', 'public', 'tests/fixtures', 'next.config.ts', 'package-lock.json'];

/** Changes with every file, whether it has become newer or older: what comes out of a ZIP brings dates of its own. */
function fingerprint() {
  const hash = createHash('sha1');
  for (const source of SOURCES) {
    const inside = fs.statSync(path.join(ROOT, source)).isDirectory() ? fs.readdirSync(path.join(ROOT, source), { recursive: true }) : [''];
    for (const name of inside.sort()) {
      const file = path.join(source, name), stat = fs.statSync(path.join(ROOT, file));
      if (stat.isFile()) hash.update(`${file} ${stat.size} ${stat.mtimeMs}\n`);
    }
  }
  return hash.digest('hex');
}

const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };
/** Every build starts by emptying this folder, so what was interrupted is not taken for finished. */
const builtFrom = path.join(ROOT, '.next/built-from');
const run = (...command) => spawnSync(process.execPath, command, { cwd: ROOT, env, encoding: 'utf8' });
if (!fs.existsSync(builtFrom) || fs.readFileSync(builtFrom, 'utf8') !== fingerprint()) {
  console.log('第一次启动，或者游戏更新过，要先准备一下，大约一分钟……');
  // The same two steps as `npm run build`. The first may change files that belong to the fingerprint.
  if (run('--experimental-strip-types', '--no-warnings', 'scripts/assets/fonts.mjs').status !== 0) console.log('字体没能更新，先用现成的，不影响玩。');
  const sources = fingerprint();
  const { status, stdout, stderr } = run(next, 'build');
  if (status !== 0) giveUp(`${stdout}\n${stderr}\n没有准备好，原因在上面。更新过的话，先运行一次 npm install。`);
  fs.writeFileSync(builtFrom, sources);
}

// ───────────────────────── play ─────────────────────────

function hasModelKey() {
  const file = path.join(ROOT, '.env.local');
  const { GOOGLE_GENERATIVE_AI_API_KEY, ANTHROPIC_API_KEY } = { ...(fs.existsSync(file) ? parseEnv(fs.readFileSync(file, 'utf8')) : {}), ...env };
  return Boolean(GOOGLE_GENERATIVE_AI_API_KEY || ANTHROPIC_API_KEY);
}

async function greet() {
  const [origin, ...others] = await homeOrigins(port);
  console.log(`\n游戏已启动\n\n  这台电脑：${new URL(`http://localhost:${port}`).origin}`);
  if (origin) {
    console.log(`  平板手机：${origin}`);
    for (const other of others) console.log(`  打不开就试：${other}`);
    // Colours of its own, because a terminal with a bright background would turn the code into its negative.
    console.log(`\n${renderUnicodeCompact(origin, { border: 2 }).split('\n').map(line => styleText(['whiteBright', 'bgBlack'], line)).join('\n')}\n`);
    console.log('平板手机连上同一个 Wi-Fi，扫码就能打开。');
    if (process.platform === 'win32') console.log('打不开的话，多半是 Windows 防火墙拦着：弹窗问起 Node.js，要点「允许」。改法见 README。');
  } else {
    console.log('\n电脑没有连上网络，只能在这台电脑上玩。连上 Wi-Fi 再启动一次，平板和手机就能进来。');
  }
  if (!hasModelKey()) console.log('没有配置模型密钥，照样能从头玩到尾：自己打字提问时，人物只有写好的回答；入局模式里，空位上的角色照剧本里的证词说话。');
  console.log('要停下，关掉这个窗口，或者按 Ctrl+C。进度随时都存着。');
}

const server = spawn(process.execPath, [next, 'start', '-p', String(port)], { cwd: ROOT, env: { ...env, MM_HOME_PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
let greeted = false, stopping = false;
server.stdout.on('data', chunk => {
  if (greeted || !/ready/i.test(String(chunk))) return;
  greeted = true;
  void greet();
});
server.on('exit', code => {
  if (!stopping) console.error(greeted ? '\n游戏意外停了，原因在上面。进度还在，重新启动就能接着玩。' : '\n没能启动，原因在上面。');
  process.exit(stopping ? 0 : code ?? 1);
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    stopping = true;
    // Asked politely, Next waits until the last tablet has closed the game. Every move is saved the moment it is made.
    server.kill('SIGKILL');
  });
}
