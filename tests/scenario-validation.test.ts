// Scenarios that hosts bring along: what is wrong with one is told in Chinese, with the place, and all of it at once.

import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { Refusal } from '../lib/room/errors.ts';
import { importScenario } from '../lib/scenarios/import.ts';
import { parseScenario } from '../lib/scenarios/schema.ts';
import { analyzeSolvability } from '../lib/scenarios/solvability.ts';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';

/** As it arrives at the server: fields without a value are left out. */
const good = JSON.parse(JSON.stringify(toScenario(miniCase, miniAssets)));
/** Any part of it may be spoiled. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Draft = any;
const spoiled = (spoil: (draft: Draft) => void): Draft => {
  const draft = structuredClone(good);
  spoil(draft);
  return draft;
};
/** `expected` = exactly what is said about it. */
function says(name: string, spoil: (draft: Draft) => void, ...expected: string[]): void {
  const { scenario, problems } = parseScenario(spoiled(spoil));
  const said = problems.map(({ message }) => message);
  check(name, said.join('\n') === expected.join('\n') && Boolean(scenario) === (expected.length === 0), said.join(' | '));
}

console.log('The blank template:');
const template = JSON.parse(readFileSync(new URL('../public/scenario-template.json', import.meta.url), 'utf8'));
check('it can be played as it is, and nothing is missing in it', isDeepStrictEqual(importScenario(template), template) && analyzeSolvability(template).length === 0);
/** The names of all fields that any of the parts has: `lines.brokenBy`. */
const fieldsOf = (value: unknown, at = ''): string[] => (Array.isArray(value) ? value.flatMap(entry => fieldsOf(entry, at))
  : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, entry]) => [`${at}.${key}`, ...fieldsOf(entry, key)]) : []);
const shown = new Set(fieldsOf(template));
const missing = [...new Set(fieldsOf(good)), '.characters', 'characters.testimony'].filter(field => !shown.has(field) && !/picture|portrait|narrations|lines\.id|goals\.votes/.test(field));
check('it shows everything that a scenario can have', missing.length === 0, missing.join());

console.log('The shape:');
check('a scenario that is in order comes back as it was', isDeepStrictEqual(parseScenario(good).scenario, good));
says('a wrong type', draft => { draft.characters[1].age = '三十'; }, '第 2 个人物的 age：要是数字');
says('something missing', draft => { delete draft.characters[1].age; }, '第 2 个人物的 age：缺这一项，要是数字');
says('something empty', draft => { draft.locations[2].clues[1].content = ''; }, '第 3 个地点的第 2 条线索的 content：不能空着');
says('a word that is not one of the choices', draft => { draft.difficulty = 'very hard'; draft.locations[0].clues[0].type = 'secret'; },
  'difficulty：只能是 easy、medium 或 hard', '第 1 个地点的第 1 条线索的 type：只能是 public 或 private');
says('yes and no are not texts', draft => { draft.characters[0].isKiller = 'false'; }, '第 1 个人物的 isKiller：要是 true 或 false');
says('a list and a group', draft => { draft.characters[0].secrets = '秘密'; draft.setting = []; }, 'setting：要写成 { … }', '第 1 个人物的 secrets：要写成列表 [ … ]');
says('nobody and nowhere', draft => { draft.characters = []; draft.locations = []; }, 'characters：至少要有两个，不然没有人可以怀疑', 'locations：至少要有一个');
says('somebody alone', draft => {
  draft.characters = draft.characters.slice(1, 2);
  Object.assign(draft.characters[0], { relationships: [], lines: [], privateScript: '字'.repeat(100) });
  draft.timeline = [];
}, 'characters：至少要有两个，不然没有人可以怀疑');
says('too little to play by', draft => {
  Object.assign(draft.characters[0], { publicInfo: '太短', privateScript: '也太短', introduction: undefined, knowledge: [], lines: [], objectives: [] });
}, '第 1 个人物的 publicInfo：至少写 50 个字，大家靠它认识这个人', '第 1 个人物的 objectives：至少要有一个', '第 1 个人物的 privateScript：至少写 100 个字，演这个人全靠它');
says('the round of a clue starts at one', draft => { draft.locations[0].clues[0].availableInRound = 0; }, '第 1 个地点的第 1 条线索的 availableInRound：最小是 1');
says('and is a whole number', draft => { draft.locations[0].clues[0].availableInRound = 1.5; }, '第 1 个地点的第 1 条线索的 availableInRound：要是整数');
/** The first character with nothing but the script. */
const bare = (draft: Draft): Draft => {
  for (const key of ['introduction', 'knowledge', 'lines', 'phrases', 'spares', 'goals']) delete draft.characters[0][key];
  return Object.assign(draft.characters[0], { privateScript: '字'.repeat(100) });
};
says('what a character says may be left out', draft => { bare(draft); });
says('or be there in short, with all its parts', draft => { Object.assign(bare(draft), { privateScript: '', testimony: { open: ['话'.repeat(98)], claimed: [], admitted: ['一', '二'] } }); });
says('but not with one missing', draft => { bare(draft).testimony = { open: [], claimed: [] }; }, '第 1 个人物的 testimony 的 admitted：缺这一项，要写成列表 [ … ]');
says('or with something else in it', draft => { bare(draft).testimony = { open: [], claimed: [1], admitted: [] }; }, '第 1 个人物的 testimony 的 claimed 的第 1 项：要是文字');
says('a line may not be empty, or wait for a clue that nobody can find', draft => { bare(draft).lines = [{ text: '' }, { text: '我在家。', needs: ['ev_01', 'ev_99'] }]; },
  '第 1 个人物的第 1 句台词的 text：不能空着', '第 1 个人物的第 2 句台词的 needs 的第 2 项：没有这个 id 的线索');
says('or be broken by nothing there is', draft => { bare(draft).lines = [{ text: '我在家。', isClaim: true, brokenBy: [['ev_01'], ['ev_01', 'st_99'], []] }]; },
  '第 1 个人物的第 1 句台词的 brokenBy 的第 3 项：至少要有一个 id', '第 1 个人物的第 1 句台词的 brokenBy 的第 2 项：没有这个 id 的线索，也没有这个 id 的台词');
const waiting = '这个人没有这个 id 的台词，或者那一句没有写 brokenBy';
says('or come after one that cannot be broken, or that somebody else says', draft => {
  bare(draft).lines = [{ id: 'a', text: '我在家。' }, { text: '好吧。', after: 'a' }, { text: '好吧。', after: 'c' }, { id: 'c', text: '我在家。', brokenBy: [['ev_01']] }, { text: '好吧。', after: 'st_04' }];
}, `第 1 个人物的第 2 句台词的 after：${waiting}`, `第 1 个人物的第 5 句台词的 after：${waiting}`);
says('or after itself, by a detour', draft => { bare(draft).lines = [['a', 'b'], ['b', 'a']].map(([id, after]) => ({ id, after, text: '好吧。', brokenBy: [['ev_01']] })); },
  ...[1, 2].map(i => `第 1 个人物的第 ${i} 句台词的 after：绕了一圈又要先等这一句，谁也听不到它`));
says('or be about nobody', draft => { bare(draft).lines = [{ text: '他很好。', about: 'ch_b' }, { text: '他很好。', about: 'victim' }, { text: '他很好。', about: 'ghost' }]; },
  '第 1 个人物的第 3 句台词的 about：没有这个 id 的人物，也不是 victim、event 或 self');
says('or have the id of another one', draft => { draft.characters[2].lines.push({ id: 'st_01', text: '我也在家。' }); }, `第 3 个人物的第 ${good.characters[2].lines.length + 1} 句台词的 id：和前面的重了，要各不相同`);
says('phrases of every kind, or none', draft => { delete draft.characters[0].phrases.deny; draft.characters[1].phrases.ask = []; }, '第 1 个人物的 phrases 的 deny：缺这一项，要写成列表 [ … ]', '第 2 个人物的 phrases 的 ask：至少要有一句');
says('nobody to spare', draft => { draft.characters[0].spares = ['ghost']; }, '第 1 个人物的 spares 的第 1 项：没有这个 id 的人物');
says('goals that can be told at the end', draft => {
  bare(draft).goals = [{ kind: 'be_happy', text: '开心', points: 1 }, { kind: 'vote_right', text: '投对', points: 0 }, { kind: 'other_not_accused', characterId: 'ghost', text: '护着他', points: 1 }, { kind: 'card_shown', cardId: 'ev_99', text: '亮出来', points: 1 }];
}, '第 1 个人物的第 1 件要做到的事的 kind：只能是 vote_right、not_accused、votes_at_most、other_not_accused、card_shown 或 card_hidden', '第 1 个人物的第 2 件要做到的事的 points：最小是 1');
says('and that are about something', draft => { bare(draft).goals = [{ kind: 'other_not_accused', characterId: 'ghost', text: '护着他', points: 1 }, { kind: 'card_shown', cardId: 'ev_99', text: '亮出来', points: 1 }]; },
  '第 1 个人物的第 1 件要做到的事的 characterId：没有这个 id 的人物', '第 1 个人物的第 2 件要做到的事的 cardId：没有这个 id 的线索');
const plain = parseScenario(spoiled(draft => { bare(draft).lines = [{ text: '我在家。' }]; })).scenario?.characters[0].lines;
check('the words alone will do', JSON.stringify(plain) === '[{"text":"我在家。","availableInRound":1,"needs":[],"keywords":[]}]', JSON.stringify(plain));
says('pictures may be left out', draft => { delete draft.setting.picture; delete draft.locations[0].picture; delete draft.locations[0].clues[0].picture; });
const elsewhere = ['https://example.com/a.webp', '//example.com/a.webp', '/\\example.com/a.webp', '/\t/example.com/a.webp', 'a.webp', 'javascript:alert(1)'];
for (const src of elsewhere) says(`but they are never fetched from elsewhere: ${JSON.stringify(src)}`, draft => { draft.locations[1].picture.src = src; }, '第 2 个地点的 picture 的 src：要是这台服务器上的图片，从 / 写起');
says('not even while they load', draft => { draft.setting.picture.placeholder = 'url(//example.com/a.webp)'; }, 'setting 的 picture 的 placeholder：要是 data:image 或 # 开头的颜色');
says('words and minutes for some of the phases', draft => { draft.narrations = { INTRO: '开场' }; draft.phaseDurations = { INTRO: 5 }; });
says('if they are words and minutes', draft => { draft.narrations = { INTRO: 1 }; draft.phaseDurations = { INTRO: '五分钟' }; }, 'narrations 的 INTRO：要是文字', 'phaseDurations 的 INTRO：要是数字');
says('something else altogether', draft => { for (const key of Object.keys(draft)) delete draft[key]; }, ...['id', 'title', 'description'].map(key => `${key}：缺这一项，要是文字`),
  'playerCount：缺这一项，要写成 { … }', 'difficulty：缺这一项，只能是 easy、medium 或 hard', 'estimatedDuration：缺这一项，要是数字', 'setting：缺这一项，要写成 { … }',
  'case：缺这一项，要写成 { … }', ...['characters', 'locations', 'timeline'].map(key => `${key}：缺这一项，要写成列表 [ … ]`));
check('not even a scenario', [null, 3, '剧本', []].every(data => parseScenario(data).problems.map(({ message }) => message).join() === '剧本：要写成 { … }'));

console.log('The parts fit together:');
says('two culprits', draft => { draft.characters[0].isKiller = true; }, 'characters：有 2 个人的 isKiller 是 true，凶手只能有一个');
says('no culprit', draft => { draft.characters[1].isKiller = false; }, 'characters：没有凶手，要有一个人的 isKiller 是 true');
says('a relation to nobody', draft => { draft.characters[2].relationships[1].characterId = 'ghost'; }, '第 3 个人物的第 2 条关系的 characterId：没有这个 id 的人物');
says('nobody in the timeline', draft => { draft.timeline[2].involvedCharacters.push('ghost'); }, '第 3 条时间线的 involvedCharacters 的第 3 项：没有这个 id 的人物');
says('the same person twice', draft => { draft.characters.push({ ...draft.characters[0], lines: undefined }); }, '第 4 个人物的 id：和前面的重了，要各不相同');
says('ids that every object has from the start', draft => { draft.locations[3].id = 'constructor'; draft.locations[2].clues[0].id = '__proto__'; }, '第 3 个地点的第 1 条线索的 id：这个名字程序自己要用，换一个', '第 4 个地点的 id：这个名字程序自己要用，换一个');
says('the same place twice', draft => { draft.locations[3].id = draft.locations[0].id; }, '第 4 个地点的 id：和前面的重了，要各不相同');
says('the same clue in two places', draft => { draft.locations[2].clues.push({ ...draft.locations[0].clues[0] }); }, '第 3 个地点的第 4 条线索的 id：和前面的重了，要各不相同');

/** A new clue in each of three places, with what has to be found before. */
const chain = (...needs: (string | string[] | undefined)[]) => (draft: Draft): void => {
  needs.forEach((prerequisite, i) => { draft.locations[1 + i].clues[0] = { ...draft.locations[1 + i].clues[0], id: `c${i + 1}`, ...(prerequisite ? { prerequisite } : {}) }; });
};
const circle = '绕了一圈又要先有这条线索，谁也找不到它';
says('one clue may lead to the next, and several to one', chain(undefined, 'c1', ['c1', 'c2']));
says('but not to one that is nowhere', chain('ghost'), '第 2 个地点的第 1 条线索的 prerequisite：没有这个 id 的线索');
says('nor to something that is no id at all', draft => { draft.locations[0].clues[0].prerequisite = 123; }, '第 1 个地点的第 1 条线索的 prerequisite：要是一条线索的 id，或者几条的列表');
says('nor around in a circle', chain('c2', 'c1', 'c1'), `第 2 个地点的第 1 条线索的 prerequisite：${circle}`, `第 3 个地点的第 1 条线索的 prerequisite：${circle}`);
says('nor by a detour', chain(['ev_01', 'c3'], undefined, ['ev_01', 'c1']), `第 2 个地点的第 1 条线索的 prerequisite：${circle}`, `第 4 个地点的第 1 条线索的 prerequisite：${circle}`);
says('nor to itself', chain('c1'), `第 2 个地点的第 1 条线索的 prerequisite：${circle}`);

console.log('Bringing one along:');
const attempt = (data: unknown): Refusal['problem'] | string => {
  try {
    return importScenario(data).title;
  } catch (cause) {
    return (cause as Refusal).problem;
  }
};
check('a good one is taken', attempt(good) === good.title);
check('without what nobody has asked for', !JSON.stringify(importScenario(spoiled(draft => { draft.characters[0].note = 'EXTRA'; draft.note = 'EXTRA'; }))).includes('EXTRA'));
check('one mistake', JSON.stringify(attempt(spoiled(draft => { draft.characters[1].age = null; }))) === '{"code":"invalid_scenario","error":"这个剧本有 1 处要改","issues":[{"message":"第 2 个人物的 age：要是数字"}]}');
const { error, issues = [] } = attempt({}) as Refusal['problem'];
check('many mistakes: the first ones are enough to begin with', error === '这个剧本有 11 处要改，先看前 5 处' && issues.map(({ message }) => message.split('：')[0]).join() === 'id,title,description,playerCount,difficulty', `${error} ${issues.length}`);
const spoiledTexts = JSON.parse(JSON.stringify(good, (key, value: unknown) => (typeof value === 'string' && !['type', 'difficulty', 'theme'].includes(key) ? `SECRET-${value}` : typeof value === 'number' ? 'SECRET' : value)));
check('what somebody has written is never repeated', parseScenario(spoiledTexts).problems.length > 10 && !JSON.stringify(parseScenario(spoiledTexts)).includes('SECRET'));

finish();
