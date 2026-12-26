// Lets one writer per voice polish the spoken and narrated text of a case without being able to break it.
//
//   node scripts/case/lines.ts export <caseId>          parts/ → voice/<who>.json, one file per voice
//   node scripts/case/lines.ts apply  <caseId>          voice/<who>.new.json → parts/
//   node scripts/case/lines.ts pairs  <caseId>          voice/<who>.pairs.json for blind judges (which of X and Y is better?)
//   node scripts/case/lines.ts tally  <caseId>          counts voice/<who>.votes-*.json, puts the old text back where it won
//
// A writer answers with { "<at>": "new text" } for the lines they change. A line is refused when a time, a number, a
// name or the wording of a recorded statement got lost or crept in: those are facts other cards rely on.
// Prints ids and numbers only, never authored text.

import fs from 'node:fs';
import path from 'node:path';

import { BANNED } from '../../lib/case-engine/validate.ts';

type Json = Record<string, unknown>;
interface Line { at: string; speaker?: string; emotion?: string; records?: string; text: string }
interface Block { kind: string; id: string; lines: Line[] }

const [command, caseId] = process.argv.slice(2);
if (!['export', 'apply', 'pairs', 'tally'].includes(command) || !/^[a-z][a-z0-9-]+$/.test(caseId ?? '')) {
  console.error('usage: lines.ts export|apply|pairs|tally <caseId>');
  process.exit(2);
}
const folder = path.join(import.meta.dirname, '../../content/cases', caseId);
const voice = path.join(folder, 'voice');
const read = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as T;
const write = (file: string, value: unknown): void => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); };
const saved = <T>(name: string): T | undefined => (fs.existsSync(path.join(voice, name)) ? read<T>(path.join(voice, name)) : undefined);

const parts = new Map(fs.readdirSync(path.join(folder, 'parts')).filter(name => name.endsWith('.json')).sort().map(name => [name, read<Json>(path.join(folder, 'parts', name))]));

// ───────────────────────── who says what ─────────────────────────

const voices = new Map<string, Block[]>();
const names = new Set<string>();
const statements = new Map<string, string>();
const list = (value: unknown): Json[] => (Array.isArray(value) ? value as Json[] : []);

for (const [name, part] of parts) {
  const at = (...steps: (string | number)[]) => `${name}#/${steps.join('/')}`;
  const add = (who: string, kind: string, id: string, lines: Line[]) => {
    const block = { kind, id, lines: lines.filter(line => typeof line.text === 'string' && line.text) };
    if (block.lines.length) voices.set(who, [...(voices.get(who) ?? []), block]);
  };
  const spoken = (value: unknown, ...steps: (string | number)[]): Line[] => list(value).map((line, i) => (
    typeof line === 'string' ? { at: at(...steps, i), text: line } : { at: at(...steps, i, 'text'), speaker: line.speaker as string, emotion: line.emotion as string, records: line.records as string, text: line.text as string }));
  const field = (owner: Json, key: string, ...steps: (string | number)[]): Line => ({ at: at(...steps, key), text: owner[key] as string });

  for (const statement of list(part.statements)) statements.set(statement.id as string, statement.text as string);
  if (part.victim) names.add((part.victim as Json).name as string);
  list(part.characters).forEach((person, i) => {
    const id = person.id as string;
    names.add(person.name as string);
    for (const key of ['greeting', 'deflections', 'rebuffs']) add(id, key, id, spoken(person[key], 'characters', i, key));
  });
  list(part.topics).forEach((topic, i) => add(topic.characterId as string, 'topic', topic.id as string, [{ ...field(topic, 'question', 'topics', i), speaker: 'detective' }, ...spoken(topic.lines, 'topics', i, 'lines')]));
  list(part.reactions).forEach((entry, i) => add(entry.characterId as string, 'reaction', `${entry.cardId}#${i}`, spoken(entry.lines, 'reactions', i, 'lines')));
  list(part.contradictions).forEach((entry, i) => add(entry.characterId as string, 'contradiction', entry.id as string, spoken(entry.lines, 'contradictions', i, 'lines')));
  for (const [id, lines] of Object.entries(part.wrongAccusation ?? {})) add(id, 'wrongAccusation', id, spoken(lines, 'wrongAccusation', id));
  if (part.showdown) {
    const showdown = part.showdown as Json;
    const culprit = list(showdown.confession).find(line => /^ch_/.test(String(line.speaker)))?.speaker as string ?? 'story';
    add(culprit, 'showdown', 'intro', spoken(showdown.intro, 'showdown', 'intro'));
    list(showdown.rounds).forEach((round, i) => { for (const key of ['rebuttal', 'success', 'miss']) add(culprit, 'showdown', `${round.id}/${key}`, spoken(round[key], 'showdown', 'rounds', i, key)); });
    add(culprit, 'showdown', 'confession', spoken(showdown.confession, 'showdown', 'confession'));
  }
  if (part.assistant) {
    const assistant = part.assistant as Json;
    names.add(assistant.name as string);
    add('assistant', 'tips', 'tips', Object.entries(assistant.tips as Record<string, string>).map(([key, text]) => ({ at: at('assistant', 'tips', key), text })));
    add('assistant', 'banter', 'banter', spoken(assistant.banter, 'assistant', 'banter'));
  }
  list(part.scenes).forEach((scene, i) => add('world', 'scene', scene.id as string, [
    field(scene, 'description', 'scenes', i), field(scene, 'lockedHint', 'scenes', i),
    ...list(scene.hotspots).map((spot, k) => field(spot, 'text', 'scenes', i, 'hotspots', k)),
  ]));
  list(part.evidence).forEach((item, i) => add('world', 'evidence', item.id as string, [
    field(item, 'brief', 'evidence', i), field(item, 'text', 'evidence', i), ...list(item.examine).map((point, k) => field(point, 'text', 'evidence', i, 'examine', k)),
  ]));
  for (const key of ['prologue', 'interlude']) if (part[key]) add('story', key, key, spoken((part[key] as Json).beats, key, 'beats'));
  for (const [id, ending] of Object.entries((part.endings ?? {}) as Record<string, Json>)) add('story', 'ending', id, spoken(ending.paragraphs, 'endings', id, 'paragraphs'));
  list(part.epilogues).forEach((entry, i) => add('story', 'epilogue', entry.characterId as string, [field(entry, 'text', 'epilogues', i)]));
  add('story', 'truthReplay', 'truthReplay', list(part.truthReplay).map((beat, i) => field(beat, 'text', 'truthReplay', i)));
  list(part.deductions).forEach((entry, i) => add('story', 'deduction', entry.id as string, [
    ...list(entry.options).map((option, k) => field(option, 'feedback', 'deductions', i, 'options', k)), field(entry.fact as Json, 'text', 'deductions', i, 'fact'),
  ]));
}
const lineAt = new Map([...voices].flatMap(([who, blocks]) => blocks.flatMap(block => block.lines.map(line => [line.at, { who, line }] as const))));

// ───────────────────────── facts a new wording has to keep ─────────────────────────

const NUMBERS = /\d+(?:[:：]\d+)?|[〇零一二三四五六七八九十百千两半]+(?=[点时分刻更号楼层天日月年岁人名位张把只件封条枚间扇盏杯瓶步尺寸里两文元块斤次回遍])|[子丑寅卯辰巳午未申酉戌亥]时/g;
/** 「一把」 in 「一把推开」 or 「一次也没有」 is a turn of phrase rather than a fact. */
const LOOSE = /^[一两半]$/;

function factsIn(text: string): Set<string> {
  const facts = new Set((text.match(NUMBERS) ?? []).filter(token => !LOOSE.test(token)));
  for (const name of names) if (name && text.includes(name)) facts.add(name);
  return facts;
}

function refusal(line: Line, text: string): string | null {
  if (typeof text !== 'string' || !text.trim()) return 'empty';
  if (BANNED.test(text)) return 'banned word';
  if (text.length > Math.max(line.text.length * 1.4, line.text.length + 16)) return 'longer';
  const [before, after] = [factsIn(line.text), factsIn(text)];
  if ([...before].some(fact => !after.has(fact))) return 'fact lost';
  if ([...after].some(fact => !before.has(fact))) return 'fact added';
  const said = line.records && statements.get(line.records)?.replace(/[，。！？、…—\s]/g, '');
  if (said && line.text.replace(/[，。！？、…—\s]/g, '').includes(said) && !text.replace(/[，。！？、…—\s]/g, '').includes(said)) return 'statement changed';
  return null;
}

function setText(at: string, text: string): void {
  const [name, pointer] = at.split('#/');
  const steps = pointer.split('/');
  const last = steps.pop() as string;
  const owner = steps.reduce<Json>((node, step) => node[step] as Json, parts.get(name) as Json);
  owner[last] = text;
}
const saveParts = (): void => { for (const [name, part] of parts) write(path.join(folder, 'parts', name), part); };

// ───────────────────────── commands ─────────────────────────

const size = (blocks: Block[]): number => blocks.reduce((sum, block) => sum + block.lines.length, 0);

if (command === 'export') {
  for (const [who, blocks] of voices) {
    write(path.join(voice, `${who}.json`), blocks);
    console.log(`${who}: ${blocks.length} blocks, ${size(blocks)} lines`);
  }
}

if (command === 'apply') {
  for (const [who, blocks] of voices) {
    const next = saved<Record<string, string>>(`${who}.new.json`);
    if (!next) { console.log(`${who}: no answer`); continue; }
    const refused: Record<string, string[]> = {};
    const old: Record<string, string> = {};
    for (const [at, text] of Object.entries(next)) {
      const known = lineAt.get(at);
      const reason = known?.who === who ? refusal(known.line, text) : 'not theirs';
      if (reason) { (refused[reason] ??= []).push(at); continue; }
      if (text === known?.line.text) continue;
      old[at] = known?.line.text as string;
      setText(at, text);
    }
    write(path.join(voice, `${who}.old.json`), old);
    // So that the writer can try the refused lines again.
    write(path.join(voice, `${who}.refused.json`), refused);
    console.log(`${who}: ${Object.keys(old).length} of ${size(blocks)} lines changed; refused: ${Object.entries(refused).map(([reason, ats]) => `${reason} ${ats.length}`).join(', ') || 'none'}`);
  }
  saveParts();
}

if (command === 'pairs') {
  for (const [who, blocks] of voices) {
    const old = saved<Record<string, string>>(`${who}.old.json`) ?? {};
    const changed = blocks.filter(block => block.lines.some(line => old[line.at] !== undefined));
    const step = Math.max(1, changed.length / 16);
    const sample = Array.from({ length: Math.min(16, changed.length) }, (_, i) => changed[Math.floor(i * step)]);
    const newIsX = sample.map(() => Math.random() < 0.5);
    const show = (block: Block, version: 'old' | 'new') => block.lines.map(line => ({ speaker: line.speaker, text: version === 'old' ? old[line.at] ?? line.text : line.text }));
    write(path.join(voice, `${who}.pairs.json`), sample.map((block, i) => ({ n: i + 1, kind: block.kind, X: show(block, newIsX[i] ? 'new' : 'old'), Y: show(block, newIsX[i] ? 'old' : 'new') })));
    write(path.join(voice, `${who}.key.json`), newIsX.map(isX => (isX ? 'X' : 'Y')));
    console.log(`${who}: ${sample.length} of ${changed.length} changed blocks to compare`);
  }
}

if (command === 'tally') {
  for (const who of voices.keys()) {
    const key = saved<string[]>(`${who}.key.json`) ?? [];
    let [better, worse, same] = [0, 0, 0];
    for (const name of fs.readdirSync(voice).filter(file => file.startsWith(`${who}.votes-`))) {
      const votes = read<{ n: number; better: string }[]>(path.join(voice, name));
      for (const vote of votes) if (key[vote.n - 1]) { if (vote.better === key[vote.n - 1]) better += 1; else if (vote.better === 'X' || vote.better === 'Y') worse += 1; else same += 1; }
    }
    const keep = better > worse;
    if (!keep) for (const [at, text] of Object.entries(saved<Record<string, string>>(`${who}.old.json`) ?? {})) setText(at, text);
    console.log(`${who}: new better ${better}, old better ${worse}, same ${same} → ${keep ? 'kept' : 'put back'}`);
  }
  saveParts();
}
