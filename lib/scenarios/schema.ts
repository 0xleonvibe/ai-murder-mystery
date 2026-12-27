// What a scenario of classic mode has to look like. Hosts bring their own, so every complaint says what to write where.
// Places are given by number: nothing that somebody has written there is repeated.

import { z } from 'zod';

import type { ClassicPhrase } from '@/types/case';
import type { GamePhase, Scenario } from '@/types/game';

import { prerequisitesOf } from '../clues.ts';
import { FLOWS } from '../game-engine/flow.ts';

const must = (what: string) => ({ error: ({ input }: { input?: unknown }) => (input === undefined ? `缺这一项，${what}` : what) });

const text = z.string(must('要是文字'));
const filled = text.min(1, '不能空着');
/** Ids become the keys of objects, and every object has a few of its own already. */
const id = filled.refine(name => !(name in {}), '这个名字程序自己要用，换一个');
const number = z.number(must('要是数字'));
const round = number.int('要是整数').min(1, '最小是 1');
const yesOrNo = z.boolean(must('要是 true 或 false'));
const oneOf = <const T extends string>(...values: T[]) => z.enum(values, must(`只能是 ${values.slice(0, -1).join('、')} 或 ${values.at(-1)}`));
const list = <T extends z.ZodType>(entry: T) => z.array(entry, must('要写成列表 [ … ]'));
const fields = <T extends z.ZodRawShape>(shape: T) => z.object(shape, must('要写成 { … }'));
/** Pictures come from this server alone. Any other one would learn who is playing, and when. */
const address = text.regex(/^(\/[\w.%-]+)+$/, '要是这台服务器上的图片，从 / 写起');
const picture = fields({
  src: address,
  sm: address.optional(),
  blur: address.optional(),
  placeholder: text.regex(/^(data:image\/\w+;base64,[\w+/=]+|#[\da-f]{3,8})$/i, '要是 data:image 或 # 开头的颜色').optional(),
  w: number,
  h: number,
  focusX: number.optional(),
  faceY: number.optional(),
}).optional();
const perPhase = <T extends z.ZodType>(value: T) =>
  fields(Object.fromEntries(FLOWS.standard.map(phase => [phase, value.optional()])) as Record<GamePhase, z.ZodOptional<T>>).optional();

const line = fields({
  id: id.optional(),
  text: filled,
  availableInRound: round.default(1),
  needs: list(text).default([]),
  keywords: list(text).default([]),
  about: text.optional(),
  isClaim: yesOrNo.optional(),
  brokenBy: list(list(text).min(1, '至少要有一个 id')).optional(),
  retreat: filled.optional(),
  after: text.optional(),
});

const PHRASES: ClassicPhrase[] = ['deny', 'shrug', 'dodge', 'again', 'done', 'ask', 'suspect', 'vote'];
const phrases = fields(Object.fromEntries(PHRASES.map(kind => [kind, list(filled).min(1, '至少要有一句')])) as Record<ClassicPhrase, z.ZodArray<typeof filled>>);

const points = number.int('要是整数').min(1, '最小是 1');
const goal = z.discriminatedUnion('kind', [
  fields({ kind: z.literal('vote_right'), text: filled, points }),
  fields({ kind: z.literal('not_accused'), text: filled, points }),
  fields({ kind: z.literal('votes_at_most'), votes: number.int('要是整数').min(0, '最小是 0'), text: filled, points }),
  fields({ kind: z.literal('other_not_accused'), characterId: filled, text: filled, points }),
  fields({ kind: z.literal(['card_shown', 'card_hidden']), cardId: filled, text: filled, points }),
], must('只能是 vote_right、not_accused、votes_at_most、other_not_accused、card_shown 或 card_hidden'));

interface Words {
  privateScript: string;
  introduction?: string;
  knowledge?: string[];
  lines?: { text: string }[];
  testimony?: Record<string, string[]>;
}
/** What somebody has to go by who plays a character. */
const wordsOf = ({ privateScript, introduction = '', knowledge = [], lines = [], testimony = {} }: Words): string =>
  [privateScript, introduction, ...knowledge, ...lines.map(({ text }) => text), ...Object.values(testimony).flat()].join('');

const character = fields({
  id,
  name: filled,
  age: number,
  occupation: filled,
  personality: filled,
  speakingStyle: filled,
  portrait: picture,
  publicInfo: text.min(50, '至少写 50 个字，大家靠它认识这个人'),
  privateScript: text,
  introduction: filled.optional(),
  knowledge: list(filled).optional(),
  testimony: fields({ open: list(text), claimed: list(text), admitted: list(text) }).optional(),
  lines: list(line).optional(),
  phrases: phrases.optional(),
  spares: list(text).optional(),
  goals: list(goal).min(1, '至少要有一个').optional(),
  isKiller: yesOrNo,
  relationships: list(fields({ characterId: filled, publicRelation: text, privateRelation: text })),
  objectives: list(fields({ description: filled, type: oneOf('primary', 'secondary'), isSecret: yesOrNo })).min(1, '至少要有一个'),
  alibi: fields({ claimed: text, truth: text }),
  secrets: list(text),
}).refine(person => wordsOf(person).length >= 100, { path: ['privateScript'], message: '至少写 100 个字，演这个人全靠它' });

const clue = fields({
  id,
  content: filled,
  type: oneOf('public', 'private'),
  significance: text,
  availableInRound: round,
  prerequisite: z.union([text, list(text)], must('要是一条线索的 id，或者几条的列表')).optional(),
  picture,
});

const scenarioSchema = fields({
  id,
  theme: oneOf('tutorial', 'storm', 'tang', 'shanghai').optional(),
  title: filled,
  description: filled,
  playerCount: fields({ min: number, max: number }),
  difficulty: oneOf('easy', 'medium', 'hard'),
  estimatedDuration: number,
  setting: fields({ era: text, location: text, atmosphere: text, backgroundStory: text, picture }),
  case: fields({ victim: text, causeOfDeath: text, timeOfDeath: text, crimeScene: text, truth: text, murderMethod: text, motive: text }),
  characters: list(character).min(2, '至少要有两个，不然没有人可以怀疑'),
  locations: list(fields({ id, name: filled, description: text, picture, clues: list(clue) })).min(1, '至少要有一个'),
  timeline: list(fields({ time: text, event: text, involvedCharacters: list(text), isPublicKnowledge: yesOrNo })),
  narrations: perPhase(text),
  phaseDurations: perPhase(number),
}).superRefine((scenario, context) => {
  for (const [path, message] of mismatches(scenario)) context.addIssue({ code: 'custom', path, message });
});

// Compile-time proof that the runtime schema and the TypeScript contract describe the same thing.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const schemaMatchesContract: Same<z.infer<typeof scenarioSchema>, Scenario> = true;
void schemaMatchesContract;

type Path = (string | number)[];

/** Where the parts of a scenario do not fit together. */
function* mismatches({ characters, locations, timeline }: Scenario): Generator<[Path, string]> {
  // With nobody in it, one complaint is enough.
  if (!characters.length) return;
  const killers = characters.filter(({ isKiller }) => isKiller).length;
  if (killers === 0) yield [['characters'], '没有凶手，要有一个人的 isKiller 是 true'];
  if (killers > 1) yield [['characters'], `有 ${killers} 个人的 isKiller 是 true，凶手只能有一个`];

  yield* repeated(characters.map(({ id }, i) => [id, ['characters', i, 'id']]));
  yield* repeated(locations.map(({ id }, i) => [id, ['locations', i, 'id']]));
  const isPerson = (id: string): boolean => characters.some(person => person.id === id);
  for (const [i, { relationships }] of characters.entries()) {
    for (const [j, { characterId }] of relationships.entries()) {
      if (!isPerson(characterId)) yield [['characters', i, 'relationships', j, 'characterId'], '没有这个 id 的人物'];
    }
  }
  for (const [i, { involvedCharacters }] of timeline.entries()) {
    for (const [j, id] of involvedCharacters.entries()) {
      if (!isPerson(id)) yield [['timeline', i, 'involvedCharacters', j], '没有这个 id 的人物'];
    }
  }

  const clues = locations.flatMap((place, i) => place.clues.map((entry, j) => ({ ...entry, path: ['locations', i, 'clues', j] })));
  yield* repeated(clues.map(({ id, path }) => [id, [...path, 'id']]));
  const needs = new Map(clues.map(clue => [clue.id, prerequisitesOf(clue)]));
  for (const { id, path } of clues) {
    const first = needs.get(id)!;
    if (first.some(other => !needs.has(other))) yield [[...path, 'prerequisite'], '没有这个 id 的线索'];
    if (isNeededFor(id, first, needs)) yield [[...path, 'prerequisite'], '绕了一圈又要先有这条线索，谁也找不到它'];
  }

  const lines = characters.flatMap((person, i) => (person.lines ?? []).map((entry, j) => ({ ...entry, path: ['characters', i, 'lines', j] })));
  yield* repeated(lines.flatMap(({ id, path }) => (id === undefined ? [] : [[id, [...path, 'id']] as [string, Path]])));
  const isLine = (id: string): boolean => lines.some(entry => entry.id === id);
  const waits = new Map(lines.flatMap(({ id, after }) => (id === undefined ? [] : [[id, after === undefined ? [] : [after]] as const])));
  for (const { id: own, path, needs: clueIds, brokenBy = [], about, after } of lines) {
    for (const [k, id] of clueIds.entries()) if (!needs.has(id)) yield [[...path, 'needs', k], '没有这个 id 的线索'];
    for (const [k, ids] of brokenBy.entries()) if (!ids.every(id => needs.has(id) || isLine(id))) yield [[...path, 'brokenBy', k], '没有这个 id 的线索，也没有这个 id 的台词'];
    if (about !== undefined && !['victim', 'event', 'self'].includes(about) && !isPerson(about)) yield [[...path, 'about'], '没有这个 id 的人物，也不是 victim、event 或 self'];
    const spoken = characters[path[1] as number].lines!;
    if (after !== undefined && !spoken.some(({ id, brokenBy: breaks }) => id === after && breaks)) yield [[...path, 'after'], '这个人没有这个 id 的台词，或者那一句没有写 brokenBy'];
    if (own !== undefined && isNeededFor(own, waits.get(own)!, waits)) yield [[...path, 'after'], '绕了一圈又要先等这一句，谁也听不到它'];
  }
  for (const [i, { spares = [], goals = [] }] of characters.entries()) {
    for (const [j, id] of spares.entries()) if (!isPerson(id)) yield [['characters', i, 'spares', j], '没有这个 id 的人物'];
    for (const [j, entry] of goals.entries()) {
      if ('characterId' in entry && !isPerson(entry.characterId)) yield [['characters', i, 'goals', j, 'characterId'], '没有这个 id 的人物'];
      if ('cardId' in entry && !needs.has(entry.cardId)) yield [['characters', i, 'goals', j, 'cardId'], '没有这个 id 的线索'];
    }
  }
}

function* repeated(entries: [string, Path][]): Generator<[Path, string]> {
  const seen = new Set<string>();
  for (const [id, path] of entries) {
    if (seen.has(id)) yield [path, '和前面的重了，要各不相同'];
    seen.add(id);
  }
}

/** Whether something, a clue or a line, comes before one of those that come before it. */
function isNeededFor(id: string, first: string[], needs: ReadonlyMap<string, string[]>): boolean {
  const waiting = [...first];
  const passed = new Set<string>();
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    if (next === id) return true;
    if (!passed.has(next)) waiting.push(...needs.get(next) ?? []);
    passed.add(next);
  }
  return false;
}

const COUNTED: Record<string, string> = {
  characters: '个人物', relationships: '条关系', objectives: '个目标', goals: '件要做到的事', secrets: '个秘密', lines: '句台词',
  locations: '个地点', clues: '条线索', timeline: '条时间线',
};

/** `['characters', 1, 'age']` → 第 2 个人物的 age */
export function placeOf(path: readonly PropertyKey[]): string {
  const words = path.flatMap((step, i) => {
    if (typeof step === 'number') return `第${step + 1}${COUNTED[String(path[i - 1])] ?? '项'}`;
    return typeof path[i + 1] === 'number' && COUNTED[String(step)] ? [] : String(step);
  });
  return words.join('的').replace(/(?<=\w)(?=\p{Script=Han})|(?<=\p{Script=Han})(?=\w)/gu, ' ') || '剧本';
}

/** Reads a scenario, or finds everything that is wrong with it. `at` is the place for programs, `message` for people. */
export function parseScenario(data: unknown): { scenario?: Scenario; problems: { at: string; message: string }[] } {
  const { data: scenario, error } = scenarioSchema.safeParse(data);
  return { scenario, problems: (error?.issues ?? []).map(({ path, message }) => ({ at: path.join('.'), message: `${placeOf(path)}：${message}` })) };
}
