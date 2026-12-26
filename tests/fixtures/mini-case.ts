// A complete, playable case made of neutral placeholder text. Engine tests, API tests and every screen are built
// against this file, so that nobody working on code needs to open a real script. It exercises each mechanic at least
// once: two acts, a locked scene, a scene handed out as a gain, examine points, conditional content, authored
// reactions, contradictions with requirements, two- and three-card proofs, and a two-round showdown.
//
// ch_b is the culprit. Text length is deliberately realistic, because layouts are checked against it.

import type { CaseAssets, CaseFile, DialogueLine, Emotion, HotspotRect, Id } from '@/types/case';

import assets from '../../data/assets/mini-case.json' with { type: 'json' };
import rects from '../../data/assets/mini-case.rects.json' with { type: 'json' };

const pad = (n: number): string => '这是用来检查排版的示例文字，读起来应当有正常句子的长度和停顿。'.repeat(4).slice(0, n);
const say = (speaker: Id, text: string, emotion: Emotion = 'neutral'): DialogueLine => ({ speaker, text, emotion });
const options = (correct: 'a' | 'b' | 'c', topic: string) => (['a', 'b', 'c'] as const).map(id => ({
  id, text: `示例解释${id}：关于${topic}的一种说法。`, correct: id === correct,
  feedback: id === correct ? '示例反馈：所有卡片都对得上。' : '示例反馈：有一张卡片说不通，再想想。',
}));

const person = (id: Id, name: string, gender: 'female' | 'male', isCulprit: boolean, revealedBy: Id): CaseFile['characters'][number] => ({
  id, name, age: 30, gender, title: `示例身份${name}`, intro: `示例介绍：${name}的公开简介。${pad(40)}`,
  personality: '示例性格', speakingStyle: '示例口吻，句子短。', homeSceneId: id === 'ch_c' ? 'sc_2' : 'sc_1',
  greeting: [say(id, `你好，我是${name}。有什么要问的？`), say(id, '我知道的都会说。', 'guarded')],
  deflections: Array.from({ length: 8 }, (_, i) => say(id, `示例回避${i + 1}：这个我说不好，你问点别的吧。`, i % 2 ? 'guarded' : 'neutral')),
  rebuffs: Array.from({ length: 3 }, (_, i) => say(id, `示例反驳${i + 1}：这能说明什么？`, 'angry')),
  knowledge: [`${name}知道的公开事实一`, `${name}知道的公开事实二`, `${name}知道的公开事实三`],
  hides: [{ behaviour: '被问到那段时间会岔开话题', secret: `${name}私下的安排，编号${id}`, revealedWhen: { all: [revealedBy] } }],
  isCulprit, privateScript: `示例私密剧本：${name}。这天傍晚你在馆里，做过什么、看见过什么，都写在这一页；对别人说多少，由你自己定。`, secrets: [`示例秘密：${name}。`],
  objectives: [{ description: '示例目标', type: 'primary', isSecret: isCulprit }],
  alibi: { claimed: '示例说法', truth: '示例真相' },
  relationships: ['ch_a', 'ch_b', 'ch_c'].filter(other => other !== id).map(characterId => ({ characterId, publicRelation: '同事', privateRelation: '示例私下关系' })),
});

const ending = (title: string) => ({ title, paragraphs: [pad(60), pad(48)] });

export const miniCase: CaseFile = {
  schemaVersion: 2, id: 'mini-case', theme: 'tutorial', title: '示例案件', subtitle: '只用于开发和测试的占位案件', era: '示例年代', place: '示例地点',
  difficulty: 1, estimatedMinutes: 10, blurb: `示例简介。${pad(70)}`, teaser: `示例引子，${pad(28)}`,
  victim: { id: 'ch_v', name: '失主', age: 40, title: '示例身份', intro: pad(40) },
  publicFacts: { what: '一只盒子不见了。', when: '昨天傍晚', where: '示例大厅', background: pad(80) },
  publicTimeline: [{ time: '18:00', text: '大家到齐。' }, { time: '19:00', text: '发现盒子不见了。' }],
  assistant: {
    id: 'ch_z', name: '助手', intro: pad(30),
    tips: { first_scene: '点一点画面里可疑的地方。', first_evidence: '证物可以放大细看。', first_confront: '先选一句证词，再选一张卡。', can_accuse: '可以结案了。' },
    banter: ['示例闲聊一。', '示例闲聊二。', '示例闲聊三。', '示例闲聊四。'],
  },
  characters: [person('ch_a', '甲一', 'female', false, 'ct_01'), person('ch_b', '乙二', 'male', true, 'ct_04'), person('ch_c', '丙三', 'female', false, 'ct_03')],
  scenes: [
    { id: 'sc_1', name: '示例大厅', act: 1, description: pad(70), ambience: 'quiet_room', hotspots: [
      { id: 'hs_101', label: '空底座', text: pad(40), gives: { evidence: ['ev_01'] } },
      { id: 'hs_102', label: '签到簿', text: pad(40), gives: { evidence: ['ev_02'] } },
      { id: 'hs_103', label: '窗台', text: '示例观察：窗台很干净。' },
      { id: 'hs_104', label: '挂钟', text: pad(40), act: 2, notYet: '示例提示：钟挂得太高，现在看不清。', gives: { evidence: ['ev_07'] } },
    ] },
    { id: 'sc_2', name: '示例走廊', act: 1, description: pad(70), ambience: 'garden_day', hotspots: [
      { id: 'hs_201', label: '脚印', text: pad(40), gives: { evidence: ['ev_03'] } },
      { id: 'hs_202', label: '柜子', text: pad(40), requires: { all: ['ev_03'] }, notYet: '示例提示：柜门锁着。', gives: { evidence: ['ev_04'] } },
      { id: 'hs_203', label: '伞架', text: '示例观察：伞架是空的。' },
    ] },
    { id: 'sc_3', name: '示例仓库', act: 1, description: pad(70), unlock: { all: ['ct_01'] }, lockedHint: '门锁着，得有人肯说出钥匙在哪。', ambience: 'machine_room', hotspots: [
      { id: 'hs_301', label: '木箱', text: pad(40), gives: { evidence: ['ev_05'] } },
      { id: 'hs_302', label: '绳子', text: '示例观察：绳子是新的。' },
      { id: 'hs_303', label: '货单', text: pad(40), gives: { evidence: ['ev_06'] } },
    ] },
    { id: 'sc_4', name: '示例阁楼', act: 2, description: pad(70), unlock: { all: ['fa_02', 'ct_03'] }, lockedHint: '楼梯口被挡住了。', ambience: 'wind_attic', hotspots: [
      { id: 'hs_401', label: '盒子', text: pad(40), gives: { evidence: ['ev_08'] } },
      { id: 'hs_402', label: '天窗', text: '示例观察：天窗关着。' },
      { id: 'hs_403', label: '灰尘', text: '示例观察：灰上有一道空白。' },
    ] },
  ],
  evidence: [
    { id: 'ev_01', name: '空底座', kind: 'object', brief: '原本放着盒子', text: pad(60), examine: [{ id: 'ex_01', label: '底座背面', text: pad(40), gives: { statements: ['st_03'] } }] },
    { id: 'ev_02', name: '签到簿', kind: 'document', brief: '记着每个人进门的时间', text: pad(40), document: '甲一　18:05\n乙二　18:10\n丙三　18:30' },
    { id: 'ev_03', name: '泥脚印', kind: 'trace', brief: '朝着柜子去的', text: pad(50) },
    { id: 'ev_04', name: '旧照片', kind: 'photo', brief: '三个人的合影', text: pad(50) },
    { id: 'ev_05', name: '木箱', kind: 'object', brief: '箱底有新的划痕', text: pad(60), examine: [{ id: 'ex_02', label: '箱底', text: pad(40), gives: { evidence: ['ev_06'] } }] },
    { id: 'ev_06', name: '货单', kind: 'document', brief: '日期被改过', text: pad(40), document: '示例货单第 12 号\n数量：1' },
    { id: 'ev_07', name: '停住的挂钟', kind: 'object', brief: '指针停在六点四十', text: pad(50) },
    { id: 'ev_08', name: '盒子', kind: 'object', brief: '就是不见的那只', text: pad(50) },
  ],
  statements: [
    { id: 'st_01', characterId: 'ch_a', text: '我六点半才到，之前不在这里。', time: '18:30', truth: 'false', brokenBy: 'ct_01' },
    { id: 'st_02', characterId: 'ch_a', text: '盒子六点还在底座上。', time: '18:00', truth: 'true' },
    { id: 'st_03', characterId: 'ch_c', text: '底座背面的标签是我贴的。', truth: 'true' },
    { id: 'st_04', characterId: 'ch_b', text: '我从没进过仓库。', truth: 'false', brokenBy: 'ct_02' },
    { id: 'st_05', characterId: 'ch_b', text: '仓库的钥匙一直在甲一那里。', truth: 'partial' },
    { id: 'st_06', characterId: 'ch_c', text: '我听见走廊有人跑过去。', time: '18:40', truth: 'false', brokenBy: 'ct_05' },
    { id: 'st_07', characterId: 'ch_c', text: '我以前不认识他们俩。', truth: 'false', brokenBy: 'ct_03' },
    { id: 'st_08', characterId: 'ch_a', text: '钥匙六点二十借给过乙二。', time: '18:20', truth: 'true' },
    { id: 'st_09', characterId: 'ch_b', text: '六点四十我在大厅看钟，走得好好的。', time: '18:40', truth: 'false', brokenBy: 'ct_04' },
  ],
  topics: [
    topic('tp_01', 'ch_a', '到场时间', ['几点到', '什么时候到', '到场', '进门'], { statements: ['st_01'] }),
    topic('tp_02', 'ch_a', '那只盒子', ['盒子', '底座', '不见', '最后看见'], { statements: ['st_02'] }),
    topic('tp_03', 'ch_a', '仓库钥匙', ['钥匙', '借给', '谁拿着', '开门'], { statements: ['st_08'] }, { all: ['ct_01'] }),
    topic('tp_04', 'ch_b', '仓库', ['仓库', '木箱', '进去过', '里面有什么'], { statements: ['st_04'] }),
    topic('tp_05', 'ch_b', '钥匙', ['钥匙', '谁管', '锁着', '开锁'], { statements: ['st_05'] }),
    topic('tp_06', 'ch_c', '走廊的动静', ['走廊', '听见', '声音', '动静'], { statements: ['st_06'] }),
    topic('tp_07', 'ch_c', '和他们的关系', ['认识', '关系', '以前', '熟不熟'], { statements: ['st_07'] }),
    topic('tp_08', 'ch_b', '挂钟', ['挂钟', '六点四十', '看时间', '钟停了'], { statements: ['st_09'] }, { all: ['ev_07'] }, 2),
    topic('tp_09', 'ch_c', '阁楼', ['阁楼', '楼上', '楼梯', '天窗'], undefined, undefined, 2),
  ],
  reactions: [
    { characterId: 'ch_a', cardId: 'ev_01', lines: [say('ch_a', '示例反应：底座怎么空了？', 'shock')] },
    { characterId: 'ch_c', cardId: 'ev_04', requires: { all: ['ct_03'] }, lines: [say('ch_c', '示例反应：那是很多年前的事了。', 'sorrow')] },
    { characterId: 'ch_c', cardId: 'ev_04', gives: { statements: ['st_07'] }, lines: [say('ch_c', '示例反应：这照片……你从哪儿找到的？', 'guarded')] },
    { characterId: 'ch_a', cardId: 'ev_02', requires: { none: ['ct_01'] }, lines: [say('ch_a', '示例反应：上面写的，就一定是真的？', 'guarded')] },
  ],
  contradictions: [
    { id: 'ct_01', characterId: 'ch_a', statementId: 'st_01', cardIds: ['ev_02'], lines: [say('ch_a', '示例破防：好吧，我是早到了。', 'shock'), say('ch_a', '钥匙在我这儿，你拿去。', 'broken')] },
    { id: 'ct_02', characterId: 'ch_b', statementId: 'st_04', cardIds: ['ev_05', 'ev_06'], lines: [say('ch_b', '示例破防：我只是去看了一眼。', 'broken')] },
    { id: 'ct_03', characterId: 'ch_c', statementId: 'st_07', cardIds: ['ev_04'], requires: { all: ['fa_01'] }, lines: [say('ch_c', '示例破防：我们以前一起做过事。', 'sorrow')] },
    { id: 'ct_04', characterId: 'ch_b', statementId: 'st_09', cardIds: ['ev_07'], lines: [say('ch_b', '示例破防：……我记错了。', 'broken')] },
    { id: 'ct_05', characterId: 'ch_c', statementId: 'st_06', cardIds: ['ev_08'], lines: [say('ch_c', '示例破防：跑过去的人是我。', 'sorrow')] },
  ],
  deductions: [
    { id: 'dd_01', question: '盒子是什么时候不见的？', requires: { all: ['ev_01'] }, proofs: [['ev_01', 'st_02']], options: options('b', '时间'), fact: { id: 'fa_01', title: '六点以后才不见', text: pad(50) }, hints: ['想想谁最后见过它。', '底座和一句证词能对上。', '空底座，加上甲一说六点还在。'], core: true },
    { id: 'dd_02', question: '谁能打开仓库？', requires: { all: ['ct_01'] }, proofs: [['fa_01', 'st_08', 'ev_05'], ['fa_01', 'st_08', 'ev_06']], options: options('a', '钥匙'), fact: { id: 'fa_02', title: '钥匙借出去过', text: pad(50) }, hints: ['跟着钥匙走。', '有人承认借出过钥匙。', '结论一、借钥匙的证词、仓库里的东西。'], core: true },
    { id: 'dd_03', question: '盒子怎么上的阁楼？', act: 2, requires: { all: ['ev_08'] }, proofs: [['ev_08', 'fa_02']], options: options('c', '搬运'), fact: { id: 'fa_03', title: '从仓库转移的', text: pad(50) }, hints: ['盒子不会自己走。', '仓库是中转。', '盒子，加上钥匙的结论。'], core: true },
  ],
  prologue: { title: '序章', beats: [{ text: pad(36), backdrop: 'keyart' }, { text: pad(30) }, { text: '这件事总得有人弄清楚。', speaker: 'ch_z', backdrop: 'sc_1' }] },
  interlude: { title: '中场', beats: [{ text: pad(36), backdrop: 'interlude' }, { text: '示例转折：楼上传来一声响。', backdrop: 'black' }, { text: '上去看看。', speaker: 'ch_z' }] },
  gates: { act1: { of: ['ct_01', 'fa_01', 'fa_02', 'ct_02', 'ev_04'], need: 4 }, accuse: { of: ['fa_03', 'ct_04', 'fa_02'], need: 3 } },
  solution: {
    culpritId: 'ch_b',
    methods: (['a', 'b', 'c', 'd'] as const).map(id => ({ id, text: `示例手法${id}：一种做法的说明。`, correct: id === 'c' })),
    motives: (['a', 'b', 'c', 'd'] as const).map(id => ({ id, text: `示例动机${id}：一种理由的说明。`, correct: id === 'a' })),
    methodExplained: pad(60), motiveExplained: pad(60),
  },
  showdown: {
    intro: [say('ch_b', '示例对决：你凭什么说是我？', 'angry')],
    rounds: [
      { id: 'sd_1', rebuttal: [say('ch_b', '示例辩解一：我没有钥匙。', 'guarded')], prompt: '证明他能打开仓库', cardIds: ['st_08', 'fa_02'], success: [say('ch_b', '示例动摇一。', 'shock')], miss: [say('ch_b', '示例嘲讽一：就这个？', 'smile')] },
      { id: 'sd_2', rebuttal: [say('ch_b', '示例辩解二：我当时在大厅。', 'guarded')], prompt: '证明他当时不在大厅', cardIds: ['ev_07', 'fa_03'], success: [say('ch_b', '示例动摇二。', 'broken')], miss: [say('ch_b', '示例嘲讽二：你再想想。', 'smile')] },
    ],
    confession: [say('ch_b', '示例自白：是我拿的。', 'broken'), say('narrator', pad(30))],
  },
  wrongAccusation: { ch_a: [say('ch_a', '示例：真的不是我。', 'sorrow')], ch_c: [say('ch_c', '示例：你弄错了。', 'angry')] },
  endings: { perfect: ending('示例完美结局'), solved: ending('示例破案结局'), wrong: ending('示例指错结局'), cold: ending('示例悬案结局') },
  epilogues: ['ch_a', 'ch_b', 'ch_c'].map(characterId => ({ characterId, text: pad(50) })),
  truthReplay: [
    { time: '18:20', text: '示例真相：钥匙被借走。', sceneId: 'sc_1', characterIds: ['ch_a', 'ch_b'] },
    { time: '18:35', text: '示例真相：盒子被放进木箱。', sceneId: 'sc_3', characterIds: ['ch_b'] },
    { time: '18:50', text: '示例真相：盒子被搬上阁楼。', sceneId: 'sc_4', characterIds: ['ch_b'] },
    { time: '19:00', text: '示例真相：大家发现盒子不见了。', sceneId: 'sc_1' },
  ],
};

function topic(id: Id, characterId: Id, label: string, keywords: string[], gives?: CaseFile['topics'][number]['gives'], requires?: CaseFile['topics'][number]['requires'], act?: 1 | 2): CaseFile['topics'][number] {
  return {
    id, characterId, label, question: `关于${label}，你知道些什么？`, keywords, ...(act ? { act } : {}), ...(requires ? { requires } : {}),
    lines: [say(characterId, `示例回答：说到${label}……${pad(20)}`), say(characterId, '大概就是这样。', 'guarded')], ...(gives ? { gives } : {}),
  };
}

/** Painted like a real case, from mini-art.json: `bash scripts/assets/case-art.sh mini-case tutorial`. */
export const miniAssets = assets as unknown as CaseAssets; // JSON has no tuples
export const miniRects: Record<Id, HotspotRect> = rects;
