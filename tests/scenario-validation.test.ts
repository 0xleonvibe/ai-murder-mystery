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
const missing = Object.keys(good).filter(key => !(key in template));
check('it shows everything that a scenario can have', missing.length === 0 && ['testimony', 'lines'].every(key => key in template.characters[0]), missing.join());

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
  draft.characters[0].relationships = [];
  draft.timeline = [];
}, 'characters：至少要有两个，不然没有人可以怀疑');
says('too little to play by', draft => {
  Object.assign(draft.characters[0], { publicInfo: '太短', privateScript: '也太短', testimony: undefined, objectives: [] });
}, '第 1 个人物的 publicInfo：至少写 50 个字，大家靠它认识这个人', '第 1 个人物的 objectives：至少要有一个', '第 1 个人物的 privateScript：至少写 100 个字，演这个人全靠它');
says('the round of a clue starts at one', draft => { draft.locations[0].clues[0].availableInRound = 0; }, '第 1 个地点的第 1 条线索的 availableInRound：最小是 1');
says('and is a whole number', draft => { draft.locations[0].clues[0].availableInRound = 1.5; }, '第 1 个地点的第 1 条线索的 availableInRound：要是整数');
says('testimony may be left out', draft => { delete draft.characters[0].testimony; draft.characters[0].privateScript = '字'.repeat(100); });
says('or be there with all its parts', draft => { draft.characters[0].testimony = { open: ['话'.repeat(90)], claimed: [], admitted: ['一', '二'] }; });
says('but not with one missing', draft => { draft.characters[0].testimony = { open: [], claimed: [] }; }, '第 1 个人物的 testimony 的 admitted：缺这一项，要写成列表 [ … ]');
says('or with something else in it', draft => { draft.characters[0].testimony.claimed = [1]; }, '第 1 个人物的 testimony 的 claimed 的第 1 项：要是文字');
says('lines may be left out', draft => { delete draft.characters[0].lines; });
says('but not be empty, or wait for a clue that nobody can find', draft => { draft.characters[0].lines = [{ text: '' }, { text: '我在家。', needs: ['ev_01', 'ev_99'] }]; },
  '第 1 个人物的第 1 句台词的 text：不能空着', '第 1 个人物的第 2 句台词的 needs 的第 2 项：没有这个 id 的线索');
const plain = parseScenario(spoiled(draft => { draft.characters[0].lines = [{ text: '我在家。' }]; })).scenario?.characters[0].lines;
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
says('the same person twice', draft => { draft.characters.push({ ...draft.characters[0] }); }, '第 4 个人物的 id：和前面的重了，要各不相同');
says('ids that every object has from the start', draft => { draft.locations[3].id = 'constructor'; draft.locations[2].clues[0].id = '__proto__'; }, '第 3 个地点的第 1 条线索的 id：这个名字程序自己要用，换一个', '第 4 个地点的 id：这个名字程序自己要用，换一个');
says('the same place twice', draft => { draft.locations[3].id = draft.locations[0].id; }, '第 4 个地点的 id：和前面的重了，要各不相同');
says('the same clue in two places', draft => { draft.locations[2].clues[0].id = draft.locations[0].clues[0].id; }, '第 3 个地点的第 1 条线索的 id：和前面的重了，要各不相同');

/** Three clues in one place, each with what has to be found before. */
const chain = (...needs: (string | undefined)[]) => (draft: Draft): void => {
  needs.forEach((prerequisite, i) => Object.assign(draft.locations[1 + i].clues[0], { id: `c${i + 1}`, ...(prerequisite ? { prerequisite } : {}) }));
};
const circle = '绕了一圈又要先有这条线索，谁也找不到它';
says('one clue may lead to the next', chain(undefined, 'c1', 'c2'));
says('but not to one that is nowhere', chain('ghost'), '第 2 个地点的第 1 条线索的 prerequisite：没有这个 id 的线索');
says('nor to something that is no id at all', draft => { draft.locations[0].clues[0].prerequisite = 123; }, '第 1 个地点的第 1 条线索的 prerequisite：要是文字');
says('nor around in a circle', chain('c2', 'c1', 'c1'), `第 2 个地点的第 1 条线索的 prerequisite：${circle}`, `第 3 个地点的第 1 条线索的 prerequisite：${circle}`);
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
