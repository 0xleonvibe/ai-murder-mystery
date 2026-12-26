// Turns raw generated WAVs into shippable audio plus a manifest.
//
//   node scripts/assets/build-audio.mjs [--check]
//
// - sfx:      trim silence, short fades, peak-normalise, mono
// - ambience: seamless loop (the tail is cross-faded into the head), mono, quiet. `seconds` is the loop length
// - music:    seamless loop for beds, two takes in turns where there is a second one (`explore+.wav`); one-shot with a
//             natural ending for title/truth, stereo
// - `<name>.cut` next to a recording holds [from, to] in seconds: exactly that part is used, for example a whole number of
//   bars. Or it holds "breath": a loop that dies away before it begins again, for music without an even pulse
//
// Output: public/audio/<hash>.m4a and data/assets/audio.json ({ sfx, ambience, music }). Rebuilds only what changed.
// --check only measures the results. Exit code 1 when a file is silent, clipped or badly levelled, when a loop falls
// silent in the middle, or when a piece with an ending breaks off: the generator does all of that now and then.

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { buildCache, hashedFolder, runAll, sortKeys } from './store.mjs';

const exec = promisify(execFile);
const ROOT = path.resolve(import.meta.dirname, '../..');
const RAW = path.join(ROOT, '.asset-runs/raw');
const OUT = path.join(ROOT, 'public/audio');
const MANIFEST = path.join(ROOT, 'data/assets/audio.json');
const checkOnly = process.argv.includes('--check');
const VERSION = 7;

const KINDS = {
  sfx: { lufs: null, peak: -3, channels: 1, bitrate: '96k', rate: 44100 },
  ambience: { lufs: -32, peak: -8, channels: 1, bitrate: '64k', rate: 32000, crossfade: 4 },
  music: { lufs: -20, peak: -2, channels: 2, bitrate: '128k', rate: 44100, crossfade: 5 },
};
const LOOP_MARGIN = 0.5;
const MUSIC_FADE_OUT = 2.5;
// These cues tell a story with an ending, so they play once and are followed by silence or ambience.
const ONE_SHOT = new Set(['title', 'truth']);
// Two places share the air of another one: whatever was recorded for them had traffic, voices or crackling cloth in it.
const SAME_AIR = { garden_day: 'temple', market: 'city_night' };

// Effects are matched by their loudest moment (LUFS, momentary), not by peak: a soft stroke with one sharp click
// would otherwise end up inaudible. Quiet UI touches sit well below the dramatic hits.
const SFX_LEVEL = {
  tap: -32, back: -30, page: -29, type: -34, examine: -31, confirm: -28, open: -28, close: -28, discover: -27,
  record: -27, lamp: -27, locked: -26, unlock: -26, link: -26, present: -24, stamp: -23, evidence: -23, miss: -23,
  solve: -21, round: -20, stage: -20, break: -18, win: -20, fail: -21,
};

const ffmpeg = args => exec('ffmpeg', ['-hide_banner', '-nostats', '-y', ...args], { maxBuffer: 1 << 26 });

async function duration(file) {
  const { stdout } = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Number(stdout);
}

async function measure(file) {
  const { stderr } = await ffmpeg(['-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const pick = re => Number(summary.match(re)?.[1] ?? NaN);
  return { lufs: pick(/I:\s+(-?[\d.]+|-inf) LUFS/), peak: pick(/Peak:\s+(-?[\d.]+|-inf) dBFS/) };
}

async function peakBetween(file, from, to) {
  const { stderr } = await ffmpeg(['-ss', from.toFixed(3), '-t', (to - from).toFixed(3), '-i', file, '-af', 'volumedetect', '-f', 'null', '-']);
  return Number(stderr.match(/max_volume:\s+(-?[\d.]+) dB/)?.[1] ?? -Infinity);
}

/** Sparse music pauses for a moment, but not this long and not this deep. */
async function dropouts(file, peak) {
  const { stderr } = await ffmpeg(['-i', file, '-af', `silencedetect=noise=${peak - 42}dB:d=3`, '-f', 'null', '-']);
  return [...stderr.matchAll(/silence_start: ([\d.]+)/g)].map(match => `${Math.round(Number(match[1]))} s`);
}

async function loudestMoment(file) {
  const { stderr } = await ffmpeg(['-i', file, '-af', 'apad=pad_dur=0.6,ebur128=framelog=info', '-f', 'null', '-']);
  return Math.max(...[...stderr.matchAll(/ M:\s*(-?[\d.]+)/g)].map(match => Number(match[1])));
}

// Silence at both ends would be audible as a gap in a loop and as latency in an effect. Generated clips vary
// wildly in level, so the thresholds are relative to the clip's own peak, not absolute. An effect often has a faint
// breath in front of it, which would only delay it. Both channels are mixed here already if there is to be one only:
// mixed after the limiter, they would add up to more than it allows.
async function trim(input, output, { head, tail, channels }, part) {
  const only = part ? ['-ss', String(part[0]), '-t', String(part[1] - part[0])] : [];
  const { stderr } = await ffmpeg([...only, '-i', input, '-af', 'volumedetect', '-f', 'null', '-']);
  const peak = Number(stderr.match(/max_volume:\s+(-?[\d.]+) dB/)?.[1] ?? NaN);
  if (!Number.isFinite(peak) || peak < -70) throw new Error(`silent (peak ${peak} dB)`);
  const cut = below => `silenceremove=start_periods=1:start_threshold=${-below}dB:start_silence=0.005:detection=peak`;
  const ends = part ? [] : [cut(head), 'areverse', cut(tail), 'areverse'];
  await ffmpeg([...only, '-i', input, '-af', [`volume=${(-1 - peak).toFixed(2)}dB`, ...ends].join(','), '-ac', String(channels), '-ar', '48000', output]);
}

/** One take that runs into its own beginning: its body, faded into its head, so that the last sample meets the first one. */
async function followItself(take, crossfade, output) {
  const overlap = Math.min(crossfade, await duration(take) / 4);
  await ffmpeg([
    '-i', take, '-filter_complex',
    `[0]atrim=start=${overlap},asetpts=PTS-STARTPTS[b];[0]atrim=end=${overlap},asetpts=PTS-STARTPTS[h];[b][h]acrossfade=d=${overlap}:c1=qsin:c2=qsin`,
    output,
  ]);
}

const BREATH = 1.5;

/**
 * Takes in turns, or one after itself. The one that ends dies away before the next one comes in, like a player taking a
 * breath: their keys may differ. Writes one round, from the beginning of the first take. What is left of the last one still
 * sounds there, which is why it goes in front as well.
 */
async function takeTurns(takes, output) {
  const row = await Promise.all([takes.at(-1), ...takes].map(async file => ({ file, seconds: await duration(file), gain: -23 - (await measure(file)).lufs })));
  const voices = row.map(({ seconds, gain }, i) => `[${i}]volume=${gain.toFixed(2)}dB,afade=t=in:d=${BREATH},afade=t=out:st=${(seconds - 4).toFixed(3)}:d=4[v${i}]`);
  const joins = takes.map((_, i) => `[${i ? 'j' : 'v'}${i}][v${i + 1}]acrossfade=d=${BREATH}:c1=nofade:c2=nofade[j${i + 1}]`);
  const round = row.slice(1).reduce((sum, { seconds }) => sum + seconds - BREATH, 0);
  await ffmpeg([
    ...row.flatMap(({ file }) => ['-i', file]), '-filter_complex',
    `${[...voices, ...joins].join(';')};[j${takes.length}]atrim=start=${row[0].seconds - BREATH}:duration=${round},asetpts=PTS-STARTPTS`,
    output,
  ]);
}

async function build({ kind, name, loop }, inputs, cut) {
  const spec = KINDS[kind];
  const part = cut === 'breath' ? undefined : cut;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-audio-'));
  try {
    const takes = await Promise.all(inputs.map(async (input, i) => {
      const file = path.join(tmp, `take-${i}.wav`);
      await trim(input, file, { head: kind === 'sfx' ? 34 : 50, tail: kind === 'sfx' ? 46 : 50, channels: spec.channels }, part);
      return file;
    }));
    let [current] = takes;
    let seconds = await duration(current);
    if (!(seconds > 0.05)) throw new Error('silent');

    if (loop) {
      const looped = path.join(tmp, 'loop.wav');
      await (takes.length > 1 || cut === 'breath' ? takeTurns(takes, looped) : followItself(current, spec.crossfade, looped));
      seconds = await duration(looped);
      // AAC adds a few milliseconds of silence at the start of a file. The loop points therefore sit half a second
      // inside it, and the first second is repeated after the end so that both points hear the same signal.
      current = path.join(tmp, 'padded.wav');
      await ffmpeg(['-stream_loop', '1', '-i', looped, '-t', String(seconds + 2 * LOOP_MARGIN), current]);
    }

    const level = await measure(current);
    const effect = kind === 'sfx';
    const gain = effect
      ? Math.min((SFX_LEVEL[name] ?? -26) - (await loudestMoment(current)), 36)
      // Ambience may push stray crackles into the limiter; music only its rare peaks, so that it keeps its dynamics.
      : Math.min(Number.isFinite(level.lufs) ? spec.lufs - level.lufs : 0, kind === 'ambience' ? 30 : spec.peak - level.peak + 6, 30);
    const limiter = `alimiter=limit=${(10 ** (spec.peak / 20)).toFixed(3)}:attack=1:release=40:level=false`;
    const fades = loop ? [] : [
      `afade=t=in:d=${kind === 'sfx' ? 0.002 : 0.05}`,
      `afade=t=out:st=${Math.max(0, seconds - (kind === 'sfx' ? 0.06 : MUSIC_FADE_OUT)).toFixed(3)}:d=${kind === 'sfx' ? 0.06 : MUSIC_FADE_OUT}`,
    ];
    // Brand mp42: Safari before 27.2 refuses to decode files that call themselves "M4A " (WebKit 320198).
    const encoded = path.join(tmp, 'out.m4a');
    await ffmpeg([
      '-i', current, '-af', [`volume=${gain.toFixed(2)}dB`, limiter, ...fades].join(','),
      '-ac', String(spec.channels), '-ar', String(spec.rate), '-c:a', 'aac', '-b:a', spec.bitrate,
      '-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'mp4', '-brand', 'mp42', '-movflags', '+faststart', encoded,
    ]);
    return { bytes: fs.readFileSync(encoded), seconds: Number(seconds.toFixed(6)) };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function sources() {
  const list = [];
  const wavs = dir => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.wav') && !f.endsWith('+.wav')).map(f => f.slice(0, -4)) : []);
  for (const name of wavs(path.join(RAW, 'sfx'))) list.push({ kind: 'sfx', name, keys: ['sfx', name], loop: false });
  for (const name of wavs(path.join(RAW, 'ambience'))) if (!(name in SAME_AIR)) list.push({ kind: 'ambience', name, keys: ['ambience', name], loop: true });
  const music = path.join(RAW, 'music');
  for (const theme of fs.existsSync(music) ? fs.readdirSync(music) : []) {
    for (const name of wavs(path.join(music, theme))) list.push({ kind: 'music', name, keys: ['music', theme, name], loop: !ONE_SHOT.has(name) });
  }
  return list;
}

const folder = hashedFolder(OUT, '/audio');
const cache = buildCache(path.join(ROOT, '.asset-runs/cache/audio.json'), VERSION);
const published = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
const manifest = { sfx: {}, ambience: {}, music: {} };
const problems = [];
let built = 0;

async function handle(item) {
  const rel = item.keys.join('/');
  const inputs = [`${rel}.wav`, `${rel}+.wav`].map(file => path.join(RAW, file)).filter(file => fs.existsSync(file));
  const note = path.join(RAW, `${rel}.cut`);
  const cut = fs.existsSync(note) ? JSON.parse(fs.readFileSync(note, 'utf8')) : undefined;
  const made = cut ? [...inputs, note] : inputs;
  let asset = checkOnly ? item.keys.reduce((node, key) => node?.[key], published) : cache.get(rel, made);
  if (checkOnly && !asset) throw new Error(`${rel}: not built yet`);
  if (!asset || !folder.keep(asset.src)) {
    const { bytes, seconds } = await build(item, inputs, cut);
    asset = { src: folder.put(bytes, '.m4a'), seconds, ...(item.loop ? { loop: [LOOP_MARGIN, Number((LOOP_MARGIN + seconds).toFixed(6))] } : {}) };
    built += 1;
  }
  cache.set(rel, made, asset);
  const file = path.join(ROOT, 'public', asset.src);
  const level = await measure(file);
  const spec = KINDS[item.kind];
  if (!Number.isFinite(level.peak) || level.peak < -30) problems.push(`${rel}: nearly silent (peak ${level.peak})`);
  if (level.peak > 0.5) problems.push(`${rel}: clipped (peak ${level.peak})`);
  if (spec.lufs !== null && Math.abs(level.lufs - spec.lufs) > 6) problems.push(`${rel}: loudness ${level.lufs}, wanted ${spec.lufs}`);
  if (item.loop) {
    const gaps = await dropouts(file, level.peak);
    if (gaps.length) problems.push(`${rel}: falls silent at ${gaps.join(', ')}`);
  } else if (item.kind === 'music') {
    // A piece that has ended is followed by silence in the recording. One that ran out of time is still sounding.
    const source = inputs[0];
    const end = await duration(source);
    if (await peakBetween(source, end - 0.3, end) > await peakBetween(source, 0, end) - 40) problems.push(`${rel}: breaks off`);
  }
  item.keys.slice(0, -1).reduce((parent, key) => (parent[key] ??= {}), manifest)[item.name] = asset;
}

const items = sources();
await runAll(items.map(item => () => handle(item)), os.cpus().length - 6, error => problems.push(error.message.split('\n')[0]));
for (const [name, other] of Object.entries(SAME_AIR)) manifest.ambience[name] = manifest.ambience[other];

if (!checkOnly) {
  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  fs.writeFileSync(MANIFEST, `${JSON.stringify(sortKeys(manifest), null, 2)}\n`);
  cache.save();
  if (!problems.length) folder.sweep();
}
console.log(`${items.length} sources, ${built} rebuilt, ${problems.length} problems`);
for (const problem of problems) console.log(`  ${problem}`);
if (problems.length) process.exitCode = 1;
