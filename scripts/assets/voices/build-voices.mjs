// Makes the spoken lines of a case ready to ship: public/voices/<caseId>/<hash>.m4a and data/assets/<caseId>.voices.json.
//
//   node scripts/assets/voices/build-voices.mjs <caseId>
//
// Every line gets one gain, so nothing pumps. A line that is louder or softer than the person usually is keeps half of
// that difference: a whisper stays a whisper and can still be heard on a tablet.

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { buildCache, hashedFolder, refreshCaseList, runAll, sortKeys } from '../store.mjs';

const exec = promisify(execFile);
const ROOT = path.resolve(import.meta.dirname, '../../..');
const id = process.argv[2];
const work = path.join(ROOT, '.asset-runs/voices', id);
const LOUDNESS = -18;
const PEAK = -1.5;
const VERSION = 1;

const ffmpeg = args => exec('ffmpeg', ['-hide_banner', '-nostats', '-y', ...args], { maxBuffer: 1 << 26 });

async function measure(file) {
  // Padded, because a line shorter than the measuring window of 0.4 s would count as silence.
  const { stderr } = await ffmpeg(['-i', file, '-af', 'highpass=f=70,apad=pad_dur=0.5,ebur128=peak=true:framelog=quiet', '-f', 'null', '-']);
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const pick = pattern => Number(summary.match(pattern)?.[1].replace('-inf', '-70') ?? NaN);
  return { loudness: pick(/I:\s+(\S+) LUFS/), peak: pick(/Peak:\s+(\S+) dBFS/) };
}

const read = name => { const file = path.join(work, name); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; };
const takes = read('takes.json'), report = read('report.json');

/** The take somebody has picked, or what the calm voice has read. undefined: not recorded yet, or spelled differently by now. */
function recordingOf({ key, say }) {
  const reading = createHash('sha1').update(say).digest('hex').slice(0, 8);
  const take = takes[`${key}.${reading}`]?.take;
  const file = take ? `takes/${key}.${reading}.${take}.wav` : report[key]?.said === reading ? `lines/${key}.wav` : undefined;
  return file && path.join(work, file);
}

const lines = read('lines.json');
const folder = hashedFolder(path.join(ROOT, 'public/voices', id), `/voices/${id}`);
const cache = buildCache(path.join(ROOT, `.asset-runs/cache/voices-${id}.json`), VERSION);
const width = Math.max(2, os.cpus().length - 8);
const problems = [];
const manifest = {};

const recorded = [];
await runAll(lines.map(line => async () => {
  const file = recordingOf(line);
  if (!file) throw new Error(`${line.key}: not recorded`);
  recorded.push({ ...line, file, ...(await measure(file)) });
}), width, error => problems.push(error.message));

const usual = {};
for (const speaker of new Set(recorded.map(line => line.speaker))) {
  const sorted = recorded.filter(line => line.speaker === speaker).map(line => line.loudness).sort((a, b) => a - b);
  usual[speaker] = sorted[sorted.length >> 1];
}

let built = 0;
await runAll(recorded.map(({ key, speaker, file, loudness, peak }) => async () => {
  let clip = cache.get(key, [file]);
  if (!clip || !folder.keep(clip.src)) {
    const own = Math.max(-4, Math.min(4, (loudness - usual[speaker]) / 2));
    const gain = LOUDNESS + own - loudness;
    const limiter = peak + gain > PEAK ? `,alimiter=limit=${(10 ** (PEAK / 20)).toFixed(3)}:attack=2:release=60:level=false` : '';
    const target = path.join(os.tmpdir(), `mm-voice-${process.pid}-${key}.m4a`);
    await ffmpeg([
      '-i', file, '-af', `highpass=f=70,volume=${gain.toFixed(2)}dB${limiter},afade=t=in:d=0.01`,
      '-ac', '1', '-ar', '24000', '-c:a', 'aac', '-b:a', '56k', '-map_metadata', '-1', '-fflags', '+bitexact',
      '-f', 'mp4', '-brand', 'mp42', '-movflags', '+faststart', target,
    ]);
    const { stdout } = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
    clip = { src: folder.put(fs.readFileSync(target), '.m4a'), seconds: Number(Number(stdout).toFixed(2)) };
    fs.unlinkSync(target);
    built += 1;
  }
  cache.set(key, [file], clip);
  manifest[key] = clip;
}), width, error => problems.push(error.message.split('\n')[0]));

fs.writeFileSync(path.join(ROOT, `data/assets/${id}.voices.json`), `${JSON.stringify(sortKeys(manifest), null, 1)}\n`);
cache.save();
if (!problems.length) folder.sweep();
refreshCaseList();
const minutes = Object.values(manifest).reduce((sum, clip) => sum + clip.seconds, 0) / 60;
console.log(`${Object.keys(manifest).length} of ${lines.length} lines, ${minutes.toFixed(1)} minutes, ${built} built, ${problems.length} problems`);
for (const problem of problems.slice(0, 20)) console.log(`  ${problem}`);
if (problems.length) process.exitCode = 1;
