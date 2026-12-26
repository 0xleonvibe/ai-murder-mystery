// Plays a compiled case in the terminal through the real engine, showing only what a player would see. Made for blind
// playtests by people or models who must not read the script itself.
//
//   node scripts/case/play.ts <caseId> <save.json> new
//   node scripts/case/play.ts <caseId> <save.json> <command…>      several commands: separate them with " / "
//   node scripts/case/play.ts <caseId> <save.json> report          numbers only, no story text

import fs from 'node:fs';
import path from 'node:path';

import type { ActionOutcome, CardView, CaseAction, CaseState, CaseView, DialogueLine } from '../../types/case.ts';

import { applyAction, createCaseState, projectCase } from '../../lib/case-engine/index.ts';
import { parseCase } from '../../lib/case-engine/schema.ts';

const HELP = `look                         where things stand and everything that can be done now
read <id>                    full text of a card (ev_, st_, fa_), a scene (sc_) or a person (ch_)
visit <sc> · inspect <hs> · examine <ex>
meet <ch> · ask <tp>
show <ch> <card>             see how somebody reacts to a card, no risk
confront <ch> <st> <card>    prove a statement of theirs wrong; a wrong guess costs credibility
link <dd> <card> <card…>     find the cards that together answer a question
conclude <dd> <option>       then choose the explanation
hint [dd]                    costs 2 points
advance                      finish this part, as soon as that is possible
accuse <ch> <method> <motive> · withdraw · refute <card> · retry · reveal`;

const [caseId, save, ...words] = process.argv.slice(2);
if (!caseId || !save || !words.length) {
  console.log(`usage: play.ts <caseId> <save.json> new | report | <command>\n\n${HELP}`);
  process.exit(2);
}
const root = path.resolve(import.meta.dirname, '../..');
const { file } = parseCase(JSON.parse(fs.readFileSync(path.join(root, 'data/cases', `${caseId}.json`), 'utf8')));
if (!file) throw new Error(`${caseId} is not a valid case`);

interface Save { state: CaseState; actions: number; refused: number }
const fresh = words[0] === 'new';
const game: Save = fresh ? { state: createCaseState(), actions: 0, refused: 0 } : JSON.parse(fs.readFileSync(save, 'utf8'));

const view = (): CaseView => projectCase(file, game.state, { roomId: 'play', code: 'PLAY', rev: 0, assets: null, detectives: [], llm: 'offline', rects: {} });
const people = new Map(file.characters.map(person => [person.id, person.name]));
const nameOf = (id: string): string => people.get(id) ?? (id === 'detective' ? 'You' : id === file.assistant.id ? file.assistant.name : '—');
const say = (lines: DialogueLine[]): void => { for (const line of lines) console.log(`  ${nameOf(line.speaker)}: ${line.text}`); };
const cardLine = (card: CardView): string => `${card.id} 「${card.title}」${card.characterId ? ` — ${nameOf(card.characterId)}${card.time ? `, ${card.time}` : ''}` : ''}${card.broken ? ' [proved false]' : ''}`;

function look(): void {
  const now = view();
  console.log(`\n== ${now.stage} · credibility ${now.credibility}/5 · found: ${now.evidence.length} evidence, ${now.statements.length} statements, ${now.facts.length} facts`);
  if (now.cutscene) {
    for (const beat of now.cutscene.beats) console.log(`  ${beat.speaker && beat.speaker !== 'narrator' ? `${nameOf(beat.speaker)}: ` : ''}${beat.text}`);
    console.log('  → advance');
    return;
  }
  if (now.accusationForm) {
    console.log('Accuse somebody:', now.accusationForm.suspects.map(person => `${person.id} ${person.name}`).join(' | '));
    for (const item of now.accusationForm.methods) console.log(`  method ${item.id}: ${item.text}`);
    for (const item of now.accusationForm.motives) console.log(`  motive ${item.id}: ${item.text}`);
  }
  if (now.showdown) {
    console.log(`Showdown ${now.showdown.round}/${now.showdown.totalRounds}, misses ${now.showdown.misses} of ${now.showdown.lives}`);
    say(now.showdown.rebuttal);
    console.log(`  You must show: ${now.showdown.prompt}   → refute <card>`);
  }
  if (now.epilogue) {
    console.log(`Ending: ${now.epilogue.title}`);
    for (const text of now.epilogue.paragraphs) console.log(`  ${text}`);
    if (now.epilogue.wrongLines) say(now.epilogue.wrongLines);
    if (!now.epilogue.truth) console.log('  → retry | reveal');
    if (now.epilogue.truth) {
      const { method, motive, replay, score } = now.epilogue.truth;
      console.log(`  Culprit: ${nameOf(now.epilogue.truth.culpritId)}\n  How: ${method}\n  Why: ${motive}`);
      for (const beat of replay) console.log(`  ${beat.time} ${beat.text}`);
      console.log(`  Score ${score.total} (${score.rank}): ${score.parts.map(({ label, got, max, reason }) => `${label} ${got}/${max}${reason ? ` (${reason})` : ''}`).join(', ')}${score.cap ? ` · held down: ${score.cap}` : ''}`);
    }
    return;
  }
  console.log('Places:');
  for (const scene of now.scenes) {
    console.log(`  ${scene.id} ${scene.name} ${scene.locked ? `[locked: ${scene.lockedHint}]` : scene.visited ? (scene.exhausted ? '[nothing new]' : '') : '[not visited]'}`);
    for (const spot of scene.hotspots) if (!spot.done) console.log(`      ${spot.id} ${spot.label}`);
  }
  console.log('People:');
  for (const person of now.suspects) {
    console.log(`  ${person.id} ${person.name}, ${person.title}${person.met ? '' : ' [not met]'}${person.cracks ? ` [${person.cracks} lies broken]` : ''}`);
    if (person.met) for (const topic of person.topics) if (!topic.done) console.log(`      ${topic.id} ${topic.label}`);
  }
  console.log('Cards:');
  for (const card of now.evidence) {
    const open = card.points.filter(point => !point.text).map(point => `${point.id} ${point.label}`);
    console.log(`  ${cardLine(card)} ${card.brief}${open.length ? `   (look closer: ${open.join('; ')})` : ''}`);
  }
  for (const card of [...now.statements, ...now.facts]) console.log(`  ${cardLine(card)}`);
  console.log('Questions:');
  for (const item of now.deductions) {
    console.log(`  ${item.id} ${item.question} [${item.status}${item.status === 'open' ? `, ${item.slots} cards` : ''}]`);
    for (const option of item.status === 'linked' ? item.options ?? [] : []) console.log(`      ${option.id}: ${option.text}`);
  }
  if (now.canAdvance) console.log('You may finish this part now: advance');
}

function read(id: string): void {
  const now = view();
  const evidence = now.evidence.find(card => card.id === id);
  const scene = now.scenes.find(item => item.id === id);
  const person = now.suspects.find(item => item.id === id);
  const card = [...now.statements, ...now.facts].find(item => item.id === id);
  if (evidence) {
    console.log(`${cardLine(evidence)}\n${evidence.text}${evidence.document ? `\n---\n${evidence.document}\n---` : ''}`);
    for (const point of evidence.points) if (point.text) console.log(`  ${point.label}: ${point.text}`);
  } else if (scene?.description) console.log(`${scene.name}\n${scene.description}`);
  else if (person) {
    console.log(`${person.name}, ${person.age}, ${person.title}\n${person.intro}`);
    for (const entry of person.thread) console.log(`  ${nameOf(entry.speaker)}: ${entry.text}`);
  } else if (card) console.log(`${cardLine(card)}\n${card.brief}`);
  else console.log(`${id}: you do not have that`);
}

function toAction([verb, ...args]: string[]): CaseAction | string {
  const [a, b, c] = args;
  switch (verb) {
    case 'visit': return { type: 'visit', sceneId: a };
    case 'inspect': return { type: 'inspect', hotspotId: a };
    case 'examine': return { type: 'examine', pointId: a };
    case 'meet': return { type: 'meet', characterId: a };
    case 'ask': return { type: 'ask', topicId: a };
    case 'show': return { type: 'show', characterId: a, cardId: b };
    case 'confront': return { type: 'confront', characterId: a, statementId: b, cardId: c };
    case 'link': return { type: 'link', deductionId: a, cardIds: args.slice(1) };
    case 'conclude': return { type: 'conclude', deductionId: a, optionId: b };
    case 'hint': return { type: 'hint', ...(a ? { about: a } : {}) };
    case 'advance': return game.state.stage === 'briefing' ? { type: 'begin' } : { type: 'advance', from: game.state.stage };
    case 'accuse': return { type: 'accuse', culpritId: a, methodId: b, motiveId: c };
    case 'refute': return { type: 'refute', roundId: view().showdown?.roundId ?? '', cardId: a };
    case 'withdraw': case 'retry': case 'reveal': return { type: verb };
    default: return `unknown command "${verb}"\n${HELP}`;
  }
}

function show(outcome: ActionOutcome): void {
  if (outcome.result !== 'ok') console.log(outcome.result === 'miss' ? '  ✗ that does not work' : '  (nothing new)');
  if (outcome.hits !== undefined) console.log(`  ${outcome.hits} of these cards belong to the answer`);
  say(outcome.lines);
  for (const card of outcome.gained) console.log(`  + ${cardLine(card)}`);
  for (const scene of outcome.unlockedScenes) console.log(`  + new place: ${scene.id} ${scene.name}`);
  if (outcome.tip) console.log(`  (${file!.assistant.name}: ${outcome.tip.text})`);
}

function perform(command: string[]): void {
  if (command[0] === 'look') return look();
  if (command[0] === 'read') return command.slice(1).forEach(read);
  if (command[0] === 'help') return console.log(HELP);
  const action = toAction(command);
  if (typeof action === 'string') return console.log(action);
  const before = game.state.stage;
  const result = applyAction(file!, game.state, action, { now: Date.now(), byPublicId: 'player', isHost: true, random: Math.random, newId: () => Math.random().toString(36).slice(2, 10) });
  game.actions += 1;
  console.log(`\n> ${command.join(' ')}`);
  if (!result.ok) {
    game.refused += 1;
    return console.log(`  refused: ${result.error.code}`);
  }
  game.state = result.state;
  show(result.outcome);
  if (game.state.stage !== before) look();
}

if (words[0] === 'report') {
  const { state } = game;
  const truth = view().epilogue?.truth;
  const right = state.accusation && {
    culprit: state.accusation.culpritId === file.solution.culpritId,
    method: file.solution.methods.some(item => item.id === state.accusation!.methodId && item.correct),
    motive: file.solution.motives.some(item => item.id === state.accusation!.motiveId && item.correct),
  };
  console.log(JSON.stringify({ stage: state.stage, ending: state.ending, right, retries: state.retries, actions: game.actions, refused: game.refused, counters: state.counters, score: truth?.score.total, rank: truth?.score.rank }));
} else {
  if (fresh) console.log(`${file.title} — ${file.subtitle}\n${file.era}, ${file.place}\n${file.blurb}\n\n${HELP}`);
  else for (const command of words.join(' ').split(' / ')) perform(command.trim().split(/\s+/));
  fs.mkdirSync(path.dirname(path.resolve(save)), { recursive: true });
  fs.writeFileSync(save, JSON.stringify(game));
}
