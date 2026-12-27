// A complete, playable case made of neutral placeholder text. Engine tests, API tests and every screen are built
// against this file, so that nobody working on code needs to open a real script. It exercises each mechanic at least
// once: two acts, a locked scene, a scene handed out as a gain, examine points, conditional content, authored
// reactions, contradictions with requirements, two- and three-card proofs, and a two-round showdown. Its part for classic
// mode has a voice for each of the three, a card that lies somewhere else, and every kind of goal.
//
// ch_b is the culprit. Text length is deliberately realistic, because layouts are checked against it.

import type { CaseAssets, CaseFile, ClassicPart, DialogueLine, Emotion, HotspotRect, Id } from '@/types/case';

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

const classic: ClassicPart = {
  blurb: '馆里少了一样东西。门没有撬过，最后离开大厅的就是你们几个。今晚谁也不走：各人说说自己在哪里，见过什么，有什么不愿意提。天亮以前，写下一个名字。',
  narrations: {
    READING: '先别说话。把自己那一页看完，想好哪些能讲。', INTRO: '从左手边开始，说说你是谁，昨天傍晚在哪里。', DISCUSSION_1: '东西是傍晚不见的。谁看见了什么，现在说。',
    INVESTIGATION_1: '灯都开着，去各处看看，动过的地方记下来。', DISCUSSION_2: '找到的都摆出来，一件一件对。', INVESTIGATION_2: '楼上的门开了，这回哪里都能去。',
    FINAL_DISCUSSION: '该问的趁现在问，待会儿就要落笔了。', VOTING: '写一个名字，折好，放在桌上。', REVEAL: '纸条都在这里了，一张一张念。',
  },
  pocketable: ['ev_02', 'ev_04', 'ev_06'],
  finds: [{ cardId: 'ev_06', sceneId: 'sc_3', act: 1, text: '木箱和墙中间夹着一张纸，日期那一栏被人描过。' }],
  sights: [
    { sceneId: 'sc_1', act: 1, text: '窗台很干净，窗闩从里面插着。大门到底座一共十来步，中间没有遮挡。' },
    { sceneId: 'sc_2', act: 1, text: '伞架是空的。走廊尽头有两扇门，一扇通大厅，一扇通仓库。' },
    { sceneId: 'sc_3', act: 1, text: '墙上挂着一捆新绳子。门锁没有撬过的痕迹。' },
    { sceneId: 'sc_4', act: 2, text: '天窗关着。地板上有一道拖过的印子，从楼梯口一直到墙角。' },
  ],
  roles: [
    {
      characterId: 'ch_a',
      introduction: '我叫甲一，馆里的钥匙归我管。昨天我六点半才到，进门的时候大厅里已经有人了。',
      answers: [
        { about: 'ch_b', text: '乙二来了三年，见谁都客气。太客气的人，我一般多看两眼。', keywords: ['三年', '客气', '同事'] },
        { about: 'ch_c', text: '丙三做事慢，心细，丢东西这种事不像她。', keywords: ['心细', '做事', '为人'] },
        { about: 'ch_v', text: '失主头一回来，我只跟他说过门几点关。', keywords: ['头一回', '关门', '认识他'] },
        { about: 'event', text: '我六点半进的门，看过门窗，就没再离开大厅。', keywords: ['在哪', '做什么', '进门'], lie: 'ct_01' },
        { about: 'event', text: '七点钟有人喊了一声，我跑过去，底座上已经空了。', keywords: ['七点', '喊了', '发现'] },
        { about: 'event', text: '从六点半起大厅的灯一直亮着，没有人关过。', keywords: ['开着灯', '亮着', '关灯'] },
        { about: 'self', text: '我管门，也管钥匙，别的事轮不到我。', keywords: ['管门', '做什么的', '你的差事'] },
      ],
      phrases: {
        deny: ['我？你再想想。', '找错人了，下一个。', '拿出真凭实据再说。'], shrug: ['是又怎么样。', '这有什么稀奇的。', '看过了，说明不了事。'],
        dodge: ['这个不归我管。', '不知道，别问我。', '没留意，问别人去。'], again: ['再说一遍，', '刚讲过，', '听好了，'],
        done: ['就这些。', '没了。', '我这边说完了。', '再问也是这几句。'],
        ask: ['{name}，「{clue}」，你自己说。', '「{clue}」跟{name}对得上。{name}，讲讲吧。', '先问{name}：「{clue}」怎么回事？'],
        suspect: ['要我说就是{name}，「{clue}」摆在那儿。', '{name}，「{clue}」你绕不过去。'], vote: ['挑不出别人，写{name}。', '凭感觉，{name}。'],
      },
      retreats: [{ contradictionId: 'ct_01', text: '好，我六点零五就到了。早到是去还一笔账，跟丢东西没关系。' }],
      spares: [],
      goals: [
        { kind: 'vote_right', text: '写对拿走东西的人', points: 3 }, { kind: 'card_hidden', cardId: 'ev_02', text: '别让你进门的时间传开', points: 2 },
        { kind: 'card_shown', cardId: 'ev_04', text: '让那张合影摆到桌上', points: 1 },
      ],
    },
    {
      characterId: 'ch_b',
      introduction: '各位好，我是乙二，在馆里登记藏品。昨天傍晚我一直在大厅整理册子，哪儿也没去。',
      answers: [
        { about: 'ch_a', text: '甲一管得严，东西归她管，我一向放心。', keywords: ['管得严', '放心', '为人'] },
        { about: 'ch_c', text: '丙三人很好，就是胆子小，昨晚脸色不太对。', keywords: ['胆子小', '脸色', '同事'] },
        { about: 'ch_v', text: '失主很懂行，和我聊了几句年代，我受益不少。', keywords: ['懂行', '年代', '聊过'] },
        { about: 'event', text: '从五点到七点，我在大厅的长桌边上，没有走开过。', keywords: ['在哪', '做什么', '长桌'], lie: 'ct_04' },
        { about: 'event', text: '七点前后我正在合册子，听见有人喊，才知道出了事。', keywords: ['七点', '册子', '出了事'] },
        { about: 'event', text: '六点多有人从走廊那头过去，我没抬头，不敢说是谁。', keywords: ['走廊', '有人过去', '六点多'] },
        { about: 'self', text: '我登记藏品，也登记借还，每一笔都有底。', keywords: ['登记', '借还', '做什么的'] },
      ],
      phrases: {
        deny: ['您误会了，真不是我。', '这话太重了，我担不起。', '请您再斟酌斟酌。'], shrug: ['巧合罢了，请别多想。', '凭这个下结论，早了些。', '这一件我可以慢慢解释。'],
        dodge: ['这个我确实不清楚，抱歉。', '不好乱讲，怕误了大家。', '容我想想，一时记不起。'], again: ['还是刚才那句，', '我再说明一次：', '前面提过，'],
        done: ['我知道的都说了，谢谢。', '暂时没有补充。', '该讲的都讲到了。', '大家先说，我听着。'],
        ask: ['冒昧问一句，{name}，「{clue}」您怎么看？', '「{clue}」似乎和{name}有关，可否说说？', '{name}，「{clue}」这一件，能请您解释吗？'],
        suspect: ['我不愿意这么想，可是{name}，「{clue}」对不上。', '照「{clue}」来看，{name}的话要打个折扣。'], vote: ['没有凭据，只好得罪{name}了。', '实在难选，我写{name}。'],
      },
      retreats: [
        { contradictionId: 'ct_02', text: '仓库我去看过一眼，是去核对数目。没早说，是怕各位多心。' },
        { contradictionId: 'ct_04', text: '钟停了，是我记错了时间。六点四十我不在大厅，出去透了口气。' },
      ],
      spares: [],
      goals: [
        { kind: 'not_accused', text: '别让多数人指认你', points: 3 }, { kind: 'card_hidden', cardId: 'ev_06', text: '别让改过日期的单子摆上桌', points: 2 },
        { kind: 'votes_at_most', votes: 0, text: '一票都别沾上', points: 1 },
      ],
    },
    {
      characterId: 'ch_c',
      introduction: '我……我是丙三，管仓库边上那间修补室。昨天六点半进的门，后来一直在走廊这边。',
      answers: [
        { about: 'ch_a', text: '甲一嘴上凶，其实一直照顾我，她不会的。', keywords: ['照顾', '嘴上凶', '为人'] },
        { about: 'ch_b', text: '乙二……我跟他没说过几句话，真的不熟。', keywords: ['不熟', '说过话', '同事'] },
        { about: 'ch_v', text: '失主问过我能不能修那只底座，就问了一次。', keywords: ['修补', '问过你', '能不能修'] },
        { about: 'event', text: '那会儿我就在走廊这头收拾工具，楼上没去过。', keywords: ['在哪', '做什么', '上楼'], lie: 'ct_05' },
        { about: 'event', text: '七点我听见喊声，出来的时候，大家都围在底座旁边了。', keywords: ['七点', '喊声', '围着'] },
        { about: 'event', text: '傍晚下过一阵雨，地上是湿的，我拿布擦了一遍。', keywords: ['下雨', '地上', '擦过'] },
        { about: 'self', text: '我修东西的，瓷的、木的都修，修好了就放回去。', keywords: ['修补室', '修东西', '做什么的'] },
      ],
      phrases: {
        deny: ['不是，不是我呀。', '你别吓我……', '我怎么会做这种事。'], shrug: ['这个……能说明什么吗。', '我也不知道怎么会这样。', '是有点关系，就一点点。'],
        dodge: ['我不太记得了……', '这个我说不好。', '能不能别问这个。'], again: ['我刚刚说的是，', '嗯，就是……', '还是那样，'],
        done: ['我没有别的了。', '真的，就这么多。', '想起来了再告诉你们。', '我听你们说吧。'],
        ask: ['那个……{name}，「{clue}」是不是你的呀？', '「{clue}」我看着像跟{name}有关，{name}你说呢？', '我想问问{name}，「{clue}」是怎么回事……'],
        suspect: ['我不想冤枉人，可是{name}，「{clue}」……', '我有点怕{name}，因为「{clue}」。'], vote: ['我不知道，就……{name}吧。', '对不起，我写了{name}。'],
      },
      retreats: [
        { contradictionId: 'ct_03', text: '我们以前一起做过事，照片上就是。我怕你们觉得是串通好的，才没说。' },
        { contradictionId: 'ct_05', text: '跑过去的人是我。我上楼看见了那样东西，吓得跑了，没敢讲。' },
      ],
      spares: ['ch_a'],
      goals: [
        { kind: 'vote_right', text: '写对拿走东西的人', points: 2 }, { kind: 'other_not_accused', characterId: 'ch_a', text: '别让甲一替人受过', points: 2 },
        { kind: 'card_hidden', cardId: 'ev_04', text: '别让那张合影摆到桌上', points: 2 },
      ],
    },
  ],
};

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
  classic,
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
