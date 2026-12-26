// Semantic checks on an authored case that the shape schema cannot express: references, ownership, fairness of the
// card tables, sizes and a few text rules. Messages carry codes, ids and numbers only, never authored text, so the
// output can be read by people (and agents) who must not be spoiled. Reachability is the solver's job.

import type { CaseFile, Condition, DialogueLine, Gains, Id } from '@/types/case';

import { allGains, canBeLocked, indexCase, isCard } from './rules.ts';
import type { CaseIndex } from './rules.ts';
import type { Issue } from './schema.ts';
import { checkClassic } from './validate-classic.ts';

export type Report = (code: string, at: string, message: string) => void;

/** Numbers from docs/design/SCRIPT-BRIEF.md section 5, as [min, max]. */
const FULL_SIZE = {
  characters: [5, 5], scenes: [7, 7], hotspots: [28, 42], evidence: [22, 24], points: [8, 14], topics: [38, 46],
  statements: [26, 30], contradictions: [9, 10], deductions: [8, 8], rounds: [4, 4], replay: [10, 14],
} as const;
const TUTORIAL_SIZE = {
  characters: [3, 3], scenes: [3, 3], hotspots: [9, 15], evidence: [8, 8], points: [1, 6], topics: [12, 12],
  statements: [9, 9], contradictions: [3, 3], deductions: [3, 3], rounds: [2, 2], replay: [4, 14],
} as const;

const sum = (numbers: number[]): number => numbers.reduce((total, n) => total + n, 0);
const sameSet = (a: Id[], b: Id[]): boolean => a.length === b.length && a.every(id => b.includes(id));

export function validateCase(file: CaseFile): Issue[] {
  const issues: Issue[] = [];
  const error: Report = (code, at, message) => { issues.push({ level: 'error', code, at, message }); };
  const warn: Report = (code, at, message) => { issues.push({ level: 'warning', code, at, message }); };
  const index = indexCase(file);

  uniqueIds(file, error);
  references(file, index, error);
  ownership(file, index, error, warn);
  onlyOpens(file, error);
  clock(file, error);
  choices(file, error);
  structure(file, index, error, warn);
  sources(file, error, warn);
  sizes(file, warn);
  wording(file, error, warn);
  secrecy(file, error);
  checkClassic(file, error, warn);
  return issues;
}

function uniqueIds(file: CaseFile, error: Report): void {
  const seen = new Set<Id>();
  const claim = (id: Id): void => {
    if (seen.has(id)) error('dup_id', id, 'id used more than once');
    seen.add(id);
  };
  for (const list of [file.characters, file.scenes, file.evidence, file.statements, file.topics, file.contradictions, file.deductions, file.showdown.rounds]) {
    for (const item of list) claim(item.id);
  }
  for (const scene of file.scenes) for (const hotspot of scene.hotspots) claim(hotspot.id);
  for (const evidence of file.evidence) for (const point of evidence.examine ?? []) claim(point.id);
  for (const deduction of file.deductions) claim(deduction.fact.id);
}

function references(file: CaseFile, index: CaseIndex, error: Report): void {
  const known = (id: Id): boolean => index.characters.has(id) || index.scenes.has(id) || index.hotspots.has(id) || index.points.has(id)
    || index.topics.has(id) || index.contradictions.has(id) || isCard(index, id);
  const need = (ok: boolean, at: string, id: Id): void => { if (!ok) error('bad_ref', at, `unknown id ${id}`); };
  const character = (id: Id, at: string): void => need(index.characters.has(id), at, id);
  const scene = (id: Id, at: string): void => need(index.scenes.has(id), at, id);
  const card = (id: Id, at: string): void => need(isCard(index, id), at, id);
  const condition = (value: Condition | undefined, at: string): void => {
    for (const id of [...(value?.all ?? []), ...(value?.any ?? []), ...(value?.none ?? [])]) need(known(id), at, id);
  };
  const gains = (value: Gains | undefined, at: string): void => {
    for (const id of value?.evidence ?? []) need(index.evidence.has(id), at, id);
    for (const id of value?.statements ?? []) need(index.statements.has(id), at, id);
    for (const id of value?.scenes ?? []) scene(id, at);
  };
  const lines = (value: DialogueLine[], at: string): void => {
    for (const { speaker } of value) if (speaker.startsWith('ch_') && speaker !== 'ch_z') character(speaker, at);
  };

  for (const person of file.characters) {
    scene(person.homeSceneId, person.id);
    person.hides.forEach((hidden, i) => condition(hidden.revealedWhen, `${person.id}.hides.${i}`));
    for (const relation of person.relationships) character(relation.characterId, `${person.id}.relationships`);
    lines([...person.greeting, ...person.deflections, ...person.rebuffs], person.id);
  }
  for (const place of file.scenes) {
    condition(place.unlock, place.id);
    for (const hotspot of place.hotspots) { condition(hotspot.requires, hotspot.id); gains(hotspot.gives, hotspot.id); }
  }
  for (const item of file.evidence) for (const point of item.examine ?? []) gains(point.gives, point.id);
  for (const statement of file.statements) {
    character(statement.characterId, statement.id);
    if (statement.brokenBy) need(index.contradictions.has(statement.brokenBy), statement.id, statement.brokenBy);
  }
  for (const topic of file.topics) {
    character(topic.characterId, topic.id); condition(topic.requires, topic.id); gains(topic.gives, topic.id); lines(topic.lines, topic.id);
  }
  file.reactions.forEach((reaction, i) => {
    const at = `reactions.${i}`;
    character(reaction.characterId, at); card(reaction.cardId, at); condition(reaction.requires, at); gains(reaction.gives, at); lines(reaction.lines, at);
  });
  for (const item of file.contradictions) {
    character(item.characterId, item.id);
    need(index.statements.has(item.statementId), item.id, item.statementId);
    for (const id of item.cardIds) card(id, item.id);
    condition(item.requires, item.id); gains(item.gives, item.id); lines(item.lines, item.id);
  }
  for (const item of file.deductions) {
    condition(item.requires, item.id);
    for (const id of item.proofs.flat()) card(id, item.id);
  }
  for (const [name, scenePlay] of [['prologue', file.prologue], ['interlude', file.interlude]] as const) {
    if (!scenePlay) continue;
    gains(scenePlay.gives, name);
    for (const beat of scenePlay.beats) {
      if (beat.backdrop?.startsWith('sc_')) scene(beat.backdrop, name);
      if (beat.speaker) lines([{ speaker: beat.speaker, text: '' }], name);
    }
  }
  for (const [name, gate] of [['gates.act1', file.gates.act1], ['gates.accuse', file.gates.accuse]] as const) {
    for (const id of gate?.of ?? []) need(known(id), name, id);
  }
  character(file.solution.culpritId, 'solution');
  for (const round of file.showdown.rounds) for (const id of round.cardIds) card(id, round.id);
  for (const id of Object.keys(file.wrongAccusation)) character(id, 'wrongAccusation');
  for (const { characterId } of file.epilogues) if (!['ch_z', 'ch_v'].includes(characterId)) character(characterId, 'epilogues');
  file.truthReplay.forEach((moment, i) => {
    if (moment.sceneId) scene(moment.sceneId, `truthReplay.${i}`);
    for (const id of moment.characterIds ?? []) if (id !== 'ch_v') character(id, `truthReplay.${i}`);
  });
}

function ownership(file: CaseFile, index: CaseIndex, error: Report, warn: Report): void {
  const speaksFor = (characterId: Id, ids: Id[] | undefined, at: string): void => {
    for (const id of ids ?? []) {
      const owner = index.statements.get(id)?.characterId;
      if (owner && owner !== characterId) error('statement_owner', at, `gives ${id}, which belongs to ${owner}`);
    }
  };
  for (const topic of file.topics) speaksFor(topic.characterId, topic.gives?.statements, topic.id);
  file.reactions.forEach((reaction, i) => speaksFor(reaction.characterId, reaction.gives?.statements, `reactions.${i}`));

  const pairs = new Map<string, Id>();
  for (const item of file.contradictions) {
    speaksFor(item.characterId, item.gives?.statements, item.id);
    const statement = index.statements.get(item.statementId);
    if (!statement) continue;
    if (statement.characterId !== item.characterId) error('statement_owner', item.id, `confronts ${item.characterId} with a statement of ${statement.characterId}`);
    if (statement.truth === 'true') error('breaks_truth', item.id, `${statement.id} is marked true but can be broken`);
    if (statement.brokenBy !== item.id) error('broken_by', item.id, `${statement.id}.brokenBy must be ${item.id}`);
    if (item.cardIds.includes(item.statementId)) error('self_break', item.id, 'a statement cannot break itself');
    // Two contradictions answering to the same statement and card would make the first one shadow the second.
    for (const id of item.cardIds) {
      const key = `${item.statementId}+${id}`;
      if (pairs.has(key)) error('dup_break', item.id, `${key} is already used by ${pairs.get(key)}`);
      pairs.set(key, item.id);
    }
  }
  for (const statement of file.statements) {
    const target = statement.brokenBy && index.contradictions.get(statement.brokenBy);
    if (target && target.statementId !== statement.id) error('broken_by', statement.id, `${target.id} breaks ${target.statementId}`);
    if (statement.truth === 'false' && !statement.brokenBy) warn('unbroken_lie', statement.id, 'false statement that nothing in the case disproves directly');
  }

  // A line can only take down a statement that its own block hands out.
  const records = (lines: DialogueLine[], gives: Gains | undefined, at: string): void => {
    for (const { records: id } of lines) if (id && !gives?.statements?.includes(id)) error('records', at, `records ${id}, which is not in gives.statements here`);
  };
  for (const topic of file.topics) records(topic.lines, topic.gives, topic.id);
  file.reactions.forEach((reaction, i) => records(reaction.lines, reaction.gives, `reactions.${i}`));
  for (const item of file.contradictions) records(item.lines, item.gives, item.id);
  for (const person of file.characters) records([...person.greeting, ...person.deflections, ...person.rebuffs], undefined, person.id);
}

/** Only `none` can make something disappear again, so it is kept away from everything progress depends on. */
function onlyOpens(file: CaseFile, error: Report): void {
  const conditions = [
    ...file.scenes.map(scene => scene.unlock), ...file.scenes.flatMap(scene => scene.hotspots.map(hotspot => hotspot.requires)),
    ...file.topics.map(topic => topic.requires), ...file.reactions.map(reaction => reaction.requires), ...file.contradictions.map(item => item.requires),
    ...file.deductions.map(item => item.requires), ...file.characters.flatMap(person => person.hides.map(hidden => hidden.revealedWhen)),
  ];
  const mentioned = new Set([...conditions.flatMap(value => [...(value?.all ?? []), ...(value?.any ?? []), ...(value?.none ?? [])]), ...(file.gates.act1?.of ?? []), ...file.gates.accuse.of]);
  const optional = (id: Id, at: string, condition: Condition | undefined, gives: Gains | undefined): void => {
    if (!condition?.none?.length) return;
    if (gives && Object.values(gives).some(ids => ids.length)) error('none_misuse', at, 'content with `none` must not give anything: it could be lost for good');
    if (mentioned.has(id)) error('none_misuse', at, 'content with `none` must not be named in any condition or gate');
  };
  for (const hotspot of file.scenes.flatMap(scene => scene.hotspots)) optional(hotspot.id, hotspot.id, hotspot.requires, hotspot.gives);
  for (const topic of file.topics) optional(topic.id, topic.id, topic.requires, topic.gives);
  file.reactions.forEach((reaction, i) => optional('', `reactions.${i}`, reaction.requires, reaction.gives));
  const never: [Id, Condition | undefined][] = [
    ...file.scenes.map((scene): [Id, Condition | undefined] => [scene.id, scene.unlock]), ...file.contradictions.map((item): [Id, Condition | undefined] => [item.id, item.requires]),
    ...file.deductions.map((item): [Id, Condition | undefined] => [item.id, item.requires]),
    ...file.characters.flatMap(person => person.hides.map((hidden, i): [Id, Condition | undefined] => [`${person.id}.hides.${i}`, hidden.revealedWhen])),
  ];
  for (const [at, condition] of never) if (condition?.none?.length) error('none_misuse', at, '`none` is only allowed on topics, reactions and hotspots');
}

/** The timeline tab sorts by clock time, and period names like 「亥时三刻」 do not sort by themselves. */
function clock(file: CaseFile, error: Report): void {
  const check = (time: string | undefined, sortKey: number | undefined, at: string): void => {
    if (time && sortKey === undefined && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(time)) error('sort_key', at, 'time is not HH:MM, so `at` (minutes after 00:00 of day 1) is required');
  };
  file.publicTimeline.forEach((entry, i) => check(entry.time, entry.at, `publicTimeline.${i}`));
  for (const statement of file.statements) check(statement.time, statement.at, statement.id);
}

function choices(file: CaseFile, error: Report): void {
  const oneCorrect = (options: { id: string; correct: boolean; text: string }[], at: string): void => {
    if (options.filter(option => option.correct).length !== 1) error('one_correct', at, 'needs exactly one correct option');
    if (new Set(options.map(option => option.id)).size !== options.length) error('dup_id', at, 'option ids repeat');
    if (new Set(options.map(option => option.text)).size !== options.length) error('dup_option', at, 'two options have the same text');
  };
  oneCorrect(file.solution.methods, 'solution.methods');
  oneCorrect(file.solution.motives, 'solution.motives');
  for (const deduction of file.deductions) {
    oneCorrect(deduction.options, deduction.id);
    deduction.proofs.forEach((proof, i) => {
      if (new Set(proof).size !== proof.length) error('dup_card', deduction.id, `proof ${i} repeats a card`);
      if (proof.includes(deduction.fact.id)) error('circular_proof', deduction.id, 'a deduction cannot prove itself');
      if (deduction.proofs.some((other, j) => j < i && sameSet(other, proof))) error('dup_proof', deduction.id, `proof ${i} repeats an earlier one`);
    });
    // The board shows a fixed number of slots, so a shorter alternative would silently be unreachable.
    if (new Set(deduction.proofs.map(proof => proof.length)).size > 1) error('proof_size', deduction.id, 'all proofs of one question must use the same number of cards');
  }
  const position = (options: { correct: boolean }[]): number => options.findIndex(option => option.correct);
  const positions = file.deductions.map(deduction => position(deduction.options));
  if (positions.length >= 6 && new Set(positions).size === 1) error('option_pattern', 'deductions', 'the correct option is always in the same place');
}

function structure(file: CaseFile, index: CaseIndex, error: Report, warn: Report): void {
  const culprits = file.characters.filter(person => person.isCulprit).map(person => person.id);
  if (culprits.length !== 1 || culprits[0] !== file.solution.culpritId) error('culprit', 'solution', 'exactly one character must be the culprit and match solution.culpritId');

  const twoActs = Boolean(file.interlude);
  if (twoActs !== Boolean(file.gates.act1)) error('act_gate', 'gates.act1', 'interlude and gates.act1 must be present together');
  const late = [...file.scenes, ...file.topics, ...file.deductions, ...file.scenes.flatMap(scene => scene.hotspots)].filter(item => (item.act ?? 1) === 2);
  if (!twoActs && late.length) error('act_without_interlude', late[0].id, `${late.length} items need act 2 but the case has a single act`);
  if (twoActs && !file.scenes.some(scene => scene.act === 2)) warn('act2_scenes', 'scenes', 'no scene opens in act 2');
  if (!file.scenes.some(scene => scene.act === 1 && !canBeLocked(index, scene))) error('no_entry', 'scenes', 'no scene is open at the start');
  for (const [name, gate] of [['gates.act1', file.gates.act1], ['gates.accuse', file.gates.accuse]] as const) {
    if (!gate) continue;
    if (new Set(gate.of).size !== gate.of.length) error('gate_dup', name, 'gate lists an id twice');
    if (gate.need > gate.of.length) error('gate_need', name, `needs ${gate.need} of ${gate.of.length}`);
  }
  for (const scene of file.scenes) if (canBeLocked(index, scene) && !scene.lockedHint) error('locked_hint', scene.id, 'locked scene without lockedHint');

  for (const person of file.characters) {
    const accused = file.wrongAccusation[person.id];
    if (person.isCulprit && accused) error('wrong_accusation', person.id, 'the culprit must not have a wrongAccusation entry');
    if (!person.isCulprit && !accused) error('wrong_accusation', person.id, 'missing wrongAccusation entry');
    if (!file.epilogues.some(entry => entry.characterId === person.id)) warn('no_epilogue', person.id, 'no epilogue');
    if (!file.contradictions.some(item => item.characterId === person.id)) error('no_composure', person.id, 'nobody can ever be caught lying here: add a contradiction');
    for (const other of file.characters) {
      if (other !== person && !person.relationships.some(relation => relation.characterId === other.id)) warn('no_relationship', person.id, `no relationship to ${other.id}`);
    }
    const home = index.scenes.get(person.homeSceneId);
    if (home && (home.act > 1 || canBeLocked(index, home))) error('home_scene', person.id, 'homeSceneId must be open from the start, it is the interview backdrop');
  }

  // The player should not be able to win the showdown by playing one card over and over.
  const rounds = file.showdown.rounds;
  const everywhere = rounds[0]?.cardIds.filter(id => rounds.every(round => round.cardIds.includes(id))) ?? [];
  if (rounds.length > 1 && everywhere.length) error('showdown_same_card', everywhere[0], 'one card answers every round');
}

/** Everything the player can own must come from somewhere, and should be good for something. */
function sources(file: CaseFile, error: Report, warn: Report): void {
  const given = new Set(allGains(file).flatMap(gains => [...(gains.evidence ?? []), ...(gains.statements ?? [])]));
  const used = new Set([
    ...file.contradictions.flatMap(item => [...item.cardIds, item.statementId]), ...file.deductions.flatMap(item => item.proofs.flat()),
    ...file.showdown.rounds.flatMap(round => round.cardIds),
  ]);
  for (const item of [...file.evidence, ...file.statements]) if (!given.has(item.id)) error('orphan', item.id, 'nothing gives this card to the player');
  const idle = file.evidence.filter(item => !used.has(item.id));
  if (idle.length > file.evidence.length * 0.3) warn('idle_evidence', 'evidence', `${idle.length} of ${file.evidence.length} pieces are never needed: ${idle.map(item => item.id).join(' ')}`);
  for (const deduction of file.deductions) if (deduction.core && !used.has(deduction.fact.id) && !file.gates.accuse.of.includes(deduction.fact.id)) warn('idle_fact', deduction.fact.id, 'core conclusion that nothing builds on');
}

function sizes(file: CaseFile, warn: Report): void {
  const wanted = file.theme === 'tutorial' ? TUTORIAL_SIZE : FULL_SIZE;
  const actual = countCase(file);
  for (const [name, [min, max]] of Object.entries(wanted)) {
    const n = actual[name as keyof typeof actual];
    if (n < min || n > max) warn('size', name, `${n}, wanted ${min === max ? min : `${min}–${max}`}`);
  }
}

export function countCase(file: CaseFile) {
  return {
    characters: file.characters.length, scenes: file.scenes.length, hotspots: sum(file.scenes.map(scene => scene.hotspots.length)),
    evidence: file.evidence.length, points: sum(file.evidence.map(item => item.examine?.length ?? 0)), topics: file.topics.length,
    statements: file.statements.length, contradictions: file.contradictions.length, deductions: file.deductions.length,
    rounds: file.showdown.rounds.length, reactions: file.reactions.length, replay: file.truthReplay.length,
  };
}

/** Hard content limits (SCRIPT-BRIEF section 3) and lengths the layouts are designed for. */
export const BANNED = /毒|砒霜|氰|鸩|鹤顶红|迷药|蒙汗|安眠药|麻醉|鸦片|吗啡|海洛因|病毒|细菌|瘟疫|硫酸|炸药|雷管|自杀|自尽|强奸/;
const MACHINE = /作为(一个|一名)?(AI|人工智能|语言模型)|仿佛凝固|不由得|TODO|FIXME|占位/i;

function wording(file: CaseFile, error: Report, warn: Report): void {
  const visit = (value: unknown, at: string): void => {
    if (typeof value === 'string') {
      const banned = value.match(BANNED);
      if (banned) error('banned_word', at, `contains a banned word at position ${banned.index}`);
      if (MACHINE.test(value)) warn('machine_phrase', at, 'reads like filler');
      if (/["']/.test(value) && /[\u4e00-\u9fff]/.test(value)) warn('quotes', at, 'use Chinese quotation marks');
    } else if (Array.isArray(value)) value.forEach((entry, i) => visit(entry, `${at}.${(entry as { id?: string })?.id ?? i}`));
    else if (value && typeof value === 'object') for (const [key, entry] of Object.entries(value)) visit(entry, at ? `${at}.${key}` : key);
  };
  visit(file, '');

  const limit = (text: string | undefined, max: number, at: string): void => {
    if (text && text.length > max) warn('too_long', at, `${text.length} characters, at most ${max}`);
  };
  const dialogue = (lines: DialogueLine[], at: string): void => {
    lines.forEach((line, i) => limit(line.text, 70, `${at}.${i}`));
    if (lines.length > 9) warn('too_long', at, `${lines.length} lines in one go`);
  };
  // Classic mode shows it as everything the others know about somebody (lib/scenarios/schema.ts).
  for (const person of file.characters) if (person.intro.length < 50) warn('too_short', person.id, `introduction of ${person.intro.length} characters, at least 50`);
  limit(file.subtitle, 24, 'subtitle');
  limit(file.blurb, 130, 'blurb');
  limit(file.teaser, 40, 'teaser');
  for (const scene of file.scenes) {
    limit(scene.name, 8, scene.id); limit(scene.description, 160, scene.id);
    for (const hotspot of scene.hotspots) {
      limit(hotspot.label, 8, hotspot.id); limit(hotspot.text, 140, hotspot.id); limit(hotspot.notYet, 40, hotspot.id);
      const { act = 1, requires } = hotspot;
      const waits = Math.max(act, requires?.act ?? 1) > scene.act || Boolean(requires?.all?.length || requires?.any?.length);
      if (hotspot.notYet && !waits) warn('pointless', hotspot.id, 'notYet is never seen: nothing keeps the place closed when the scene is entered');
    }
  }
  for (const item of file.evidence) {
    limit(item.name, 10, item.id); limit(item.brief, 28, item.id); limit(item.text, 180, item.id); limit(item.document, 420, item.id);
    for (const point of item.examine ?? []) { limit(point.label, 8, point.id); limit(point.text, 140, point.id); }
  }
  for (const statement of file.statements) limit(statement.text, 48, statement.id);
  for (const topic of file.topics) { limit(topic.label, 10, topic.id); limit(topic.question, 48, topic.id); dialogue(topic.lines, topic.id); }
  file.reactions.forEach((reaction, i) => dialogue(reaction.lines, `reactions.${i}`));
  for (const item of file.contradictions) dialogue(item.lines, item.id);
  for (const deduction of file.deductions) {
    limit(deduction.question, 32, deduction.id); limit(deduction.fact.title, 14, deduction.fact.id); limit(deduction.fact.text, 90, deduction.fact.id);
    for (const option of deduction.options) { limit(option.text, 60, `${deduction.id}.${option.id}`); limit(option.feedback, 80, `${deduction.id}.${option.id}`); }
  }
  telling(file, warn);

  // Two topics of one person that answer to the same word would make typed questions unpredictable.
  for (const person of file.characters) {
    const owners = new Map<string, Id>();
    for (const topic of file.topics.filter(entry => entry.characterId === person.id)) {
      for (const keyword of topic.keywords) {
        const other = owners.get(keyword);
        if (other && other !== topic.id) warn('keyword_clash', topic.id, `shares a keyword with ${other}`);
        owners.set(keyword, topic.id);
      }
    }
  }
}

/** The right answer is easily the long, careful one. Then nobody has to read the others. */
function telling(file: CaseFile, warn: Report): void {
  const questions = [
    ...file.deductions.map(({ id, options }) => ({ at: id, options })),
    { at: 'solution.methods', options: file.solution.methods }, { at: 'solution.motives', options: file.solution.motives },
  ];
  let longest = 0;
  for (const { at, options } of questions) {
    const lengths = (correct: boolean): number[] => options.filter(option => option.correct === correct).map(option => option.text.length);
    const [right] = lengths(true), others = lengths(false), lead = right - Math.max(...others);
    if (lead > 0) longest += 1;
    if (lead >= 5 || (lead >= 0 && right > 1.6 * Math.min(...others))) warn('telling_length', at, `the correct option has ${right} characters, the others ${others.join(', ')}`);
  }
  if (longest > questions.length / 2) warn('telling_pattern', 'questions', `the correct option is the longest one in ${longest} of ${questions.length} questions`);
}

/** The model may see `knowledge` and `behaviour` at any time, so neither may contain what `secret` hides. */
function secrecy(file: CaseFile, error: Report): void {
  const overlap = (open: string, secret: string, size: number): boolean => {
    for (let i = 0; i + size <= secret.length; i += 1) if (open.includes(secret.slice(i, i + size))) return true;
    return false;
  };
  for (const person of file.characters) {
    person.hides.forEach((hidden, i) => {
      const at = `${person.id}.hides.${i}`;
      const condition = hidden.revealedWhen;
      if (!condition.all?.length && !condition.any?.length) error('open_secret', at, 'revealedWhen is empty, so the model would always know the secret');
      if ([...person.knowledge, hidden.behaviour].some(text => overlap(text, hidden.secret, 12))) error('leaked_secret', at, 'knowledge or behaviour repeats part of the secret');
    });
    if (person.isCulprit && [...person.knowledge, ...person.hides.map(hidden => hidden.behaviour)].some(text => /我(就是|是)?凶手|是我杀|我杀了/.test(text))) {
      error('leaked_secret', person.id, 'always-visible text confesses the crime');
    }
  }
}
