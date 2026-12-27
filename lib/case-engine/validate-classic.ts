// Checks on the part of a case that only classic mode uses, where the players are the suspects. As in validate.ts, messages
// carry codes, ids and numbers only.

import type { CaseFile, ClassicPart, ClassicPhrase, ClassicRole, Id } from '@/types/case';

import type { Report } from './validate.ts';

/** The same number for everybody: somebody who has more to say than the others would stand out. */
const PHRASES: Record<ClassicPhrase, number> = { deny: 3, shrug: 3, dodge: 3, again: 3, done: 4, ask: 3, suspect: 2, vote: 2 };
/** What the server fills in, see lib/game-engine/prepared-lines.ts. */
const SLOTS: Partial<Record<ClassicPhrase, string[]>> = { ask: ['{name}', '「{clue}」'], suspect: ['{name}', '「{clue}」'], vote: ['{name}'] };
/** What the goals of a role are worth together, so that everybody can come out on top. */
const POINTS = 6;

const twice = (values: string[]): string[] => [...new Set(values.filter((value, i) => values.indexOf(value) !== i))];

export function checkClassic(file: CaseFile, error: Report, warn: Report): void {
  const { classic } = file;
  if (!classic) {
    if (file.theme !== 'tutorial') error('no_classic', 'classic', 'missing: every case but the tutorial can be played in classic mode');
    return;
  }
  cards(file, classic, error, warn);
  const ids = file.characters.map(({ id }) => id);
  const roles = classic.roles.map(({ characterId }) => characterId);
  for (const id of ids) if (!roles.includes(id)) error('classic_role', id, 'has no role');
  for (const id of twice(roles)) error('classic_role', id, 'has two roles');
  for (const role of classic.roles) {
    if (!ids.includes(role.characterId)) error('bad_ref', 'classic.roles', `unknown id ${role.characterId}`);
    else checkRole(file, classic, role, error, warn);
  }
  openWords(file, classic, error, warn);
  lengths(classic, warn);
}

function cards(file: CaseFile, { pocketable, finds, sights }: ClassicPart, error: Report, warn: Report): void {
  const evidence = new Set(file.evidence.map(({ id }) => id));
  const known = (id: Id, at: string): void => { if (!evidence.has(id)) error('bad_ref', at, `unknown id ${id}`); };
  for (const id of pocketable) known(id, 'classic.pocketable');
  for (const id of twice(pocketable)) error('dup_id', 'classic.pocketable', `${id} is listed twice`);
  if (pocketable.length < 6 || pocketable.length > 12) warn('size', 'classic.pocketable', `${pocketable.length}, wanted 6–12`);
  const needed = new Set([...file.contradictions.filter(({ characterId }) => characterId === file.solution.culpritId), ...file.showdown.rounds]
    .flatMap(({ cardIds }) => cardIds).filter(id => evidence.has(id)));
  const hideable = [...needed].filter(id => pocketable.includes(id)).length;
  if (hideable * 2 > needed.size) error('classic_fair', 'classic.pocketable', `${hideable} of the ${needed.size} cards that the culprit has to fear can be pocketed, at most half`);

  const isOpen = (sceneId: Id, act: number, at: string): void => {
    const scene = file.scenes.find(({ id }) => id === sceneId);
    if (!scene) error('bad_ref', at, `unknown id ${sceneId}`);
    else if (scene.act > act) error('classic_closed', at, `${sceneId} opens in act ${scene.act} only`);
  };
  for (const { cardId, sceneId, act } of finds) { known(cardId, 'classic.finds'); isOpen(sceneId, act, `classic.finds.${cardId}`); }
  for (const id of twice(finds.map(({ cardId }) => cardId))) error('dup_id', 'classic.finds', `${id} is listed twice`);
  const lying = [...file.scenes.flatMap(({ hotspots }) => hotspots), ...file.evidence.flatMap(({ examine = [] }) => examine), file.prologue]
    .flatMap(({ gives }) => gives?.evidence ?? []);
  for (const id of evidence) {
    if (!lying.includes(id) && !finds.some(({ cardId }) => cardId === id)) error('classic_find', id, 'a person hands this over in detective mode, so classic.finds has to say where it lies');
  }

  for (const { sceneId, act } of sights) isOpen(sceneId, act, 'classic.sights');
  for (const place of twice(sights.map(({ sceneId, act }) => `${sceneId} in act ${act}`))) error('dup_id', 'classic.sights', `two for ${place}`);
  for (const { id, hotspots } of file.scenes) {
    const untold = hotspots.filter(({ gives }) => !gives?.evidence?.length).length;
    if (untold && !sights.some(({ sceneId }) => sceneId === id)) warn('classic_sight', id, `${untold} places without a card, and no sight that tells what matters about them`);
  }
}

function checkRole(file: CaseFile, { pocketable }: ClassicPart, role: ClassicRole, error: Report, warn: Report): void {
  const { characterId: id, answers, phrases, retreats, spares, goals } = role;
  const others = file.characters.map(person => person.id).filter(other => other !== id);
  const someoneElse = (other: Id, at: string): void => { if (!others.includes(other)) error('bad_ref', at, `${other} is not one of the others`); };

  for (const [key, wanted] of Object.entries(PHRASES) as [ClassicPhrase, number][]) {
    const said = phrases[key], at = `${id}.phrases.${key}`, slots = SLOTS[key] ?? [];
    if (said.length !== wanted) error('classic_phrase', at, `${said.length} of them, wanted ${wanted}`);
    said.forEach((text, i) => {
      for (const slot of slots) if (!text.includes(slot)) error('classic_phrase', `${at}.${i}`, `needs ${slot}`);
      for (const slot of text.match(/\{.*?\}/g) ?? []) if (!slots.some(other => other.includes(slot))) error('classic_phrase', `${at}.${i}`, `${slot} is not filled in here`);
    });
  }

  const wanted: [Id, number][] = [...others.map((other): [Id, number] => [other, 1]), ['ch_v', 1], ['event', 2], ['self', 1]];
  for (const [about, least] of wanted) {
    const found = answers.filter(answer => answer.about === about).length;
    if (found < least) error('classic_answer', id, `${found} answers about ${about}, at least ${least}`);
  }
  if (answers.some(({ about }) => about === id)) error('classic_answer', id, 'answers about themselves belong to `self`');
  if (answers.length > 14) warn('size', `${id}.answers`, `${answers.length}, at most 14`);

  const own = file.contradictions.filter(({ characterId }) => characterId === id).map(item => item.id);
  const told = retreats.map(({ contradictionId }) => contradictionId);
  for (const ct of own) if (!told.includes(ct)) error('classic_retreat', id, `nothing to say after ${ct}`);
  for (const ct of told) if (!own.includes(ct)) error('classic_retreat', id, `${ct} is not one of theirs`);
  for (const ct of twice(told)) error('dup_id', `${id}.retreats`, `two for ${ct}`);
  answers.forEach(({ lie }, i) => { if (lie && !own.includes(lie)) error('bad_ref', `${id}.answers.${i}.lie`, `${lie} is not a contradiction of this person`); });

  for (const other of spares) someoneElse(other, `${id}.spares`);
  if (spares.length > 2) error('classic_spares', id, `${spares.length} people, at most 2: whoever spares everybody has nobody to accuse`);

  const kinds = goals.map(({ kind }) => kind), isCulprit = id === file.solution.culpritId;
  const total = goals.reduce((sum, { points }) => sum + points, 0);
  if (total !== POINTS) error('classic_goal', id, `the goals are worth ${total} together, wanted ${POINTS}`);
  if (goals.length < 3 || goals.length > 4) error('classic_goal', id, `${goals.length} goals, wanted 3 or 4`);
  if (kinds.filter(kind => kind === 'vote_right').length !== (isCulprit ? 0 : 1)) error('classic_goal', id, 'everybody but the culprit has one goal `vote_right`');
  if (isCulprit && !kinds.includes('not_accused')) error('classic_goal', id, 'the culprit needs the goal `not_accused`');
  goals.forEach((goal, i) => {
    const at = `${id}.goals.${i}`;
    if (goal.kind === 'other_not_accused') someoneElse(goal.characterId, at);
    if ('cardId' in goal && !pocketable.includes(goal.cardId)) error('classic_goal', at, `${goal.cardId} is not in classic.pocketable: it lies on the table as soon as it is found`);
  });
}

/** What everybody hears from the start: nobody may be named in what the host says, and no card before somebody has found it. */
function openWords(file: CaseFile, { blurb, narrations, roles }: ClassicPart, error: Report, warn: Report): void {
  const announced = [{ at: 'classic.blurb', text: blurb }, ...Object.entries(narrations).map(([phase, text]) => ({ at: `classic.narrations.${phase}`, text }))];
  for (const { at, text } of announced) {
    for (const { id, name } of file.characters) if (text.includes(name)) error('classic_hint', at, `names ${id}`);
  }
  const said = roles.flatMap(({ characterId: id, introduction, answers, phrases }) => [
    { at: `${id}.introduction`, id, text: introduction }, ...answers.map(({ text }, i) => ({ at: `${id}.answers.${i}`, id, text })),
    ...Object.entries(phrases).flatMap(([key, texts]) => texts.map((text, i) => ({ at: `${id}.phrases.${key}.${i}`, id, text }))),
  ]);
  for (const { at, text } of [...announced, ...said]) {
    for (const { id, name } of file.evidence) if (text.includes(name)) warn('classic_early', at, `names ${id}, which nobody may have found yet`);
  }
  said.forEach(({ at, id, text }, i) => {
    const other = said.slice(0, i).find(line => line.text === text);
    if (other) warn('classic_same', at, other.id === id ? `the same as ${other.at}` : `the same words as ${other.at}: everybody has their own way of speaking`);
  });
}

function lengths({ blurb, narrations, finds, sights, roles }: ClassicPart, warn: Report): void {
  const limit = (text: string, max: number, at: string, min = 1): void => {
    if (text.length > max) warn('too_long', at, `${text.length} characters, at most ${max}`);
    if (text.length < min) warn('too_short', at, `${text.length} characters, at least ${min}`);
  };
  limit(blurb, 120, 'classic.blurb', 50);
  for (const [phase, text] of Object.entries(narrations)) limit(text, 60, `classic.narrations.${phase}`);
  for (const { cardId, text } of finds) limit(text, 180, `classic.finds.${cardId}`);
  for (const { sceneId, text } of sights) limit(text, 160, `classic.sights.${sceneId}`);
  for (const { characterId: id, introduction, answers, phrases, retreats, goals } of roles) {
    limit(introduction, 80, `${id}.introduction`, 25);
    answers.forEach(({ text }, i) => limit(text, 60, `${id}.answers.${i}`));
    for (const [key, texts] of Object.entries(phrases)) texts.forEach((text, i) => limit(text, key in SLOTS ? 40 : 24, `${id}.phrases.${key}.${i}`));
    for (const { contradictionId, text } of retreats) limit(text, 70, `${id}.retreats.${contradictionId}`);
    goals.forEach(({ text }, i) => limit(text, 30, `${id}.goals.${i}`));
  }
}
