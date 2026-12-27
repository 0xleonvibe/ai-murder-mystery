// Batch media generation through the Codex CLI (images and audio), resumable.
//
//   node scripts/assets/run-jobs.mjs <jobs.json> [--only <id-prefix>] [--concurrency 6] [--retries 2]
//   node scripts/assets/run-jobs.mjs <jobs.json> --stale     names what is out of date and makes nothing
//   node scripts/assets/run-jobs.mjs <jobs.json> --accept    what is there is up to date from now on
//
// jobs.json: [{ id, type: 'image'|'audio', out, prompt, transparent?, refs?: string[], seconds?, needs?: string[] }]
//   `out` and `refs` are paths relative to the repo root. `needs` lists job ids that must finish first (an
//   expression sprite needs its neutral sprite as reference).
//
// A rerun makes only what is missing or out of date: next to each result lies a .stamp of the prompt and the reference
// pictures it was made from. A result without a stamp is kept as it is. Delete a file to make it again.
//
// Prints ids and status only, never prompts: job files are derived from the scripts and may hint at the plot.

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? fallback : argv[i + 1];
};
const jobsFile = argv[0];
if (!jobsFile) {
  console.error('usage: run-jobs.mjs <jobs.json> [--only prefix] [--concurrency n] [--retries n] [--stale|--accept]');
  process.exit(2);
}
const only = flag('only', '');
const concurrency = Number(flag('concurrency', 6));
const retries = Number(flag('retries', 2));
const CODEX_HOME = process.env.CODEX_HOME ?? path.join(os.homedir(), '.codex');
const LOG_DIR = path.join(ROOT, '.asset-runs', 'logs');
fs.mkdirSync(LOG_DIR, { recursive: true });

const all = JSON.parse(fs.readFileSync(jobsFile, 'utf8'));
const jobs = all.filter(job => job.id.startsWith(only));
const abs = p => path.resolve(ROOT, p);
const done = new Set(all.filter(job => !jobs.includes(job) && fs.existsSync(abs(job.out))).map(job => job.id));
const known = new Set(all.map(job => job.id));

// Windows cannot spawn the extension-less npm shim, so resolve codex.exe on PATH once.
function findCodex() {
  const names = process.platform === 'win32' ? ['codex.exe'] : ['codex'];
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  throw new Error('codex not found on PATH');
}
const CODEX = findCodex();

function promptFor(job) {
  if (job.type === 'image') {
    const args = [
      job.transparent ? 'transparent_background=true' : null,
      job.refs?.length ? `referenced_image_paths=${JSON.stringify(job.refs.map(p => abs(p).replaceAll('\\', '/')))}` : null,
    ].filter(Boolean);
    return [
      `Use ONLY your built-in image generation tool, exactly one call${args.length ? `, with ${args.join(' and ')}` : ''}. Do NOT run any shell command.`,
      job.prompt,
      'After the tool returns, reply only with the word done.',
    ].join('\n');
  }
  return [
    `Use ONLY the Sound tool generate_audio, exactly one take, seconds=${job.seconds}. Do NOT run any shell command. If the result is pending, poll get_audio_result as directed until it completes.`,
    `caption.description: ${job.prompt}`,
    'No speech, no voices, no lyrics. After it completes, reply only with the word done.',
  ].join('\n');
}

const stampFile = job => `${abs(job.out)}.stamp`;
function stampOf(job) {
  const hash = createHash('sha256').update(promptFor(job));
  for (const ref of job.refs ?? []) hash.update(fs.readFileSync(abs(ref)));
  return hash.digest('hex').slice(0, 16);
}
const upToDate = job => fs.existsSync(abs(job.out))
  && (!fs.existsSync(stampFile(job)) || fs.readFileSync(stampFile(job), 'utf8') === stampOf(job));

if (argv.includes('--stale')) {
  for (const job of jobs) if (!upToDate(job)) console.log(job.id);
  process.exit();
}
if (argv.includes('--accept')) {
  for (const job of jobs) if (fs.existsSync(abs(job.out))) fs.writeFileSync(stampFile(job), stampOf(job));
  process.exit();
}

function runCodex(job, logFile) {
  return new Promise(resolve => {
    const child = spawn(
      CODEX,
      ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'read-only', '-c', 'model_reasoning_effort="low"', '-'],
      { cwd: LOG_DIR, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true },
    );
    let out = '';
    let err = '';
    // With everything it has started: a helper that outlives codex would keep running.
    const stop = () => { if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']); else child.kill(); };
    const timer = setTimeout(stop, (job.type === 'audio' ? 900 : 420) * 1000);
    child.stdout.on('data', chunk => { out += chunk; });
    child.stderr.on('data', chunk => { err += chunk; });
    child.on('error', error => { clearTimeout(timer); resolve({ out, err: String(error) }); });
    let over = false;
    const finish = () => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      // Keep logs for debugging but never the signed download links.
      fs.writeFileSync(logFile, (out + err).replace(/https:\/\/[^"\\\s]+/g, '<url>'));
      child.stdout.destroy();
      child.stderr.destroy();
      resolve({ out, err });
    };
    child.on('close', finish);
    // 'close' waits for everybody who still holds the pipes, for ever if such a helper is among them.
    child.on('exit', () => setTimeout(finish, 3000));
    child.stdin.end(promptFor(job));
  });
}

function events(out) {
  return out.split('\n').flatMap(line => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

async function collectImage(job, out) {
  const thread = events(out).find(e => e.type === 'thread.started')?.thread_id;
  const dir = thread && path.join(CODEX_HOME, 'generated_images', thread);
  const png = dir && fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.png')).sort().at(-1) : null;
  if (!png) return 'no image produced';
  fs.copyFileSync(path.join(dir, png), abs(job.out));
  return null;
}

/** Recordings are large and slow to arrive when many come at once. Asking again is cheaper than recording again. */
async function download(url, size) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(240_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      if (size && bytes.length !== size) throw new Error('incomplete');
      return bytes;
    } catch (error) {
      if (attempt === 4) throw new Error(`download failed: ${error.message}`, { cause: error });
    }
  }
}

async function collectAudio(job, out) {
  for (const event of events(out).reverse()) {
    const item = event.item;
    if (event.type !== 'item.completed' || item?.type !== 'mcp_tool_call' || !item.result) continue;
    for (const part of item.result.content ?? []) {
      if (part.type !== 'resource_link' || part.mimeType !== 'audio/wav') continue;
      const url = new URL(part._meta['openai/downloadUrl']);
      if (url.protocol !== 'https:' || !/^[a-z0-9.-]+\.oaiusercontent\.com$/.test(url.hostname)) return 'unexpected download host';
      fs.writeFileSync(abs(job.out), await download(url, part.size));
      return null;
    }
  }
  return 'no audio produced';
}

function limitReached(text) {
  return /usage limit|rate limit reached|quota/i.test(text);
}

let stop = null;
const failed = new Map();
const started = Date.now();
const clock = () => `${String(Math.floor((Date.now() - started) / 60000)).padStart(2, '0')}:${String(Math.floor((Date.now() - started) / 1000) % 60).padStart(2, '0')}`;

async function run(job) {
  fs.mkdirSync(path.dirname(abs(job.out)), { recursive: true });
  const safe = job.id.replace(/[^\w.-]+/g, '_');
  let reason = '';
  for (let attempt = 1; attempt <= retries + 1 && !stop; attempt += 1) {
    const { out, err } = await runCodex(job, path.join(LOG_DIR, `${safe}.${attempt}.log`));
    try {
      reason = job.type === 'image' ? await collectImage(job, out) : await collectAudio(job, out);
    } catch (error) {
      reason = error.message;
    }
    if (!reason) {
      fs.writeFileSync(stampFile(job), stampOf(job));
      done.add(job.id);
      console.log(`${clock()} ok    ${job.id}`);
      return;
    }
    if (limitReached(out + err)) stop = 'codex usage limit reached';
  }
  failed.set(job.id, stop ?? reason);
  console.log(`${clock()} FAIL  ${job.id}: ${stop ?? reason}`);
}

const queue = [...jobs];
let kept = 0;
for (const job of queue) {
  for (const need of job.needs ?? []) {
    if (!known.has(need)) throw new Error(`${job.id} needs unknown job ${need}`);
  }
}
const running = new Set();
while ((queue.length || running.size) && !stop) {
  for (let i = 0; i < queue.length && running.size < concurrency; ) {
    const job = queue[i];
    const needs = job.needs ?? [];
    if (needs.some(id => failed.has(id))) {
      queue.splice(i, 1);
      failed.set(job.id, 'dependency failed');
      console.log(`${clock()} SKIP  ${job.id}: dependency failed`);
      continue;
    }
    if (!needs.every(id => done.has(id))) { i += 1; continue; }
    queue.splice(i, 1);
    if (upToDate(job)) {
      done.add(job.id);
      kept += 1;
      i = 0; // something earlier in the queue may have waited for this one
      continue;
    }
    const task = run(job).finally(() => running.delete(task));
    running.add(task);
  }
  if (!running.size) {
    if (queue.length) { console.log(`stuck: ${queue.length} jobs wait on jobs outside this selection`); process.exitCode = 1; }
    break;
  }
  await Promise.race(running);
}
await Promise.all(running);
console.log(`${clock()} finished: ${jobs.filter(job => done.has(job.id)).length}/${jobs.length} present (${kept} kept), ${failed.size} failed${stop ? ` (stopped: ${stop})` : ''}`);
if (failed.size || stop) process.exitCode = 1;
