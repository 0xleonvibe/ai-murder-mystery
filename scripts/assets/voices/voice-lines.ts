// Everything a case says out loud, prepared for voices.py.
//
//   node scripts/assets/voices/voice-lines.ts <caseId> [scenes|speaker…]
//
// Without more: everybody and everything. `scenes`: all of the narrator, and the others where the story turns: cutscenes,
// first meetings, broken lies, the confrontation. The rest of the conversations stays silent then.
//
// Reads data/cases/<caseId>.json and content/cases/<caseId>/voices.json (who sounds how, written with the script), writes
// cast.json and lines.json to .asset-runs/voices/<caseId>/. Prints numbers only.

import fs from 'node:fs';
import path from 'node:path';

import type { CaseFile, Emotion } from '@/types/case';

import { assistantLines } from '../../../lib/case-engine/assistant-lines.ts';
import { voiceKey } from '../../../lib/cases/voices.ts';

interface Line {
  key: string;
  speaker: string;
  mood: Emotion;
  /** Spelled so that the model does not misread it. */
  say: string;
}

const ROOT = path.resolve(import.meta.dirname, '../../..');
const [id, ...chosen] = process.argv.slice(2);
const only = chosen.filter(name => name !== 'scenes'), scenesOnly = chosen.length > only.length;
const read = <T>(file: string): T => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')) as T;

const file = read<CaseFile>(`data/cases/${id}.json`);
const cast = read<{ speakers: Record<string, unknown>; say: Record<string, string> }>(`content/cases/${id}/voices.json`);

const lines = new Map<string, Line>();
const respell = Object.entries(cast.say).sort(([a], [b]) => b.length - a.length);

function add(speaker: string, text: string, mood: Emotion = 'neutral'): void {
  if (speaker === 'detective' || !/\p{Script=Han}/u.test(text)) return; // the player asks in silence
  const key = voiceKey(speaker, text);
  if (lines.has(key)) return;
  lines.set(key, { key, speaker, mood, say: respell.reduce((said, [from, to]) => said.replaceAll(from, to), text) });
}

/** Every line and every beat, wherever it is. */
function walk(value: unknown): void {
  if (Array.isArray(value)) value.forEach(walk);
  else if (value && typeof value === 'object') {
    const { speaker, text, emotion } = value as { speaker?: unknown; text?: unknown; emotion?: Emotion };
    if (typeof speaker === 'string' && typeof text === 'string') add(speaker, text, emotion);
    Object.values(value).forEach(walk);
  }
}
walk([file.prologue, file.interlude, file.characters.map(({ greeting }) => greeting), file.contradictions, file.showdown, file.wrongAccusation]);
const scenes = new Set(lines.keys());
walk(file);

// The narrator reads what has no speaker: the pictures of a cutscene, how it really happened, what became of everybody.
for (const scene of [file.prologue, file.interlude]) for (const beat of scene?.beats ?? []) if (!beat.speaker) add('narrator', beat.text, beat.emotion);
for (const { text } of [...file.truthReplay, ...file.epilogues]) add('narrator', text);

for (const text of assistantLines(file)) add(file.assistant.id, text);

if (scenesOnly) for (const [key, { speaker }] of lines) if (speaker !== 'narrator' && !scenes.has(key)) lines.delete(key);
if (only.length) for (const [key, { speaker }] of lines) if (!only.includes(speaker)) lines.delete(key);

const silent = [...lines.values()].filter(line => !cast.speakers[line.speaker]).map(line => line.speaker);
if (silent.length) {
  console.error(`no voice for ${[...new Set(silent)].join(', ')}`);
  process.exit(1);
}
const folder = path.join(ROOT, '.asset-runs/voices', id);
fs.mkdirSync(folder, { recursive: true });
fs.writeFileSync(path.join(folder, 'cast.json'), JSON.stringify(cast));
fs.writeFileSync(path.join(folder, 'lines.json'), JSON.stringify([...lines.values()]));

// Not how many lines somebody has: that would tell who is there at the end.
const speakers = new Set([...lines.values()].map(({ speaker }) => speaker)).size;
const letters = [...lines.values()].reduce((sum, line) => sum + line.say.length, 0);
console.log(`${lines.size} lines, ${letters} characters, about ${Math.round(letters / 4.2 / 60)} minutes, ${speakers} speakers`);
const figures = [...lines.values()].filter(line => /\d/.test(line.say)).length;
if (figures) console.log(`${figures} lines with figures: write them in words under \`say\` in voices.json, or they are read as chance will have it`);
