import type { CardView, DialogueLine } from '@/types/case';

/** Things to find in the first scene of the development case, in percent. */
export const SPOTS: [name: string, x: number, y: number][] = [['簿子', 13, 62], ['玻璃罩', 48, 30], ['挂钟', 70, 17], ['花盆', 91, 37]];

/** Neutral filler: nothing here comes from a case. */
export const CARDS: CardView[] = [
  { id: 'evidence', kind: 'evidence', title: '证物一', brief: '占位说明，写清它在哪里、什么样子、哪里不对劲。' },
  { id: 'statement', kind: 'statement', title: '另一个人的证词，跟这一句对不上。', brief: '某人' },
  { id: 'fact', kind: 'fact', title: '已经推出来的一条结论', brief: '占位说明。' },
  { id: 'evidence-long', kind: 'evidence', title: '名字特别长的一件证物', brief: '占位说明。' },
  { id: 'statement-long', kind: 'statement', title: '占位证词写满六十个字，用来看清卡片放不下的时候怎么收尾：那天晚上我一直在楼下，九点以后没有离开过，也没有看见他上楼去。', brief: '名字长的人' },
  { id: 'fact-long', kind: 'fact', title: '名字特别长的一条结论要分成三行', brief: '占位说明。' },
];

/** The usual length, a long one, as long as a line may be (SCRIPT-BRIEF.md), and longer than that. */
export const STATEMENTS = [
  '这一句是证词，之后可以拿来对质。',
  '那天晚上我一直待在自己的房间里，九点以后没有出过门，也没有听见任何奇怪的声音，你可以去问别人。',
  '那天晚上我一直待在自己的房间里，九点以后没有出过门，也没有听见任何奇怪的声音，快到十点的时候还同隔壁说过话，你去问他吧。',
  '那天晚上我一直待在自己的房间里，九点以后没有出过门，也没有听见任何奇怪的声音，快到十点的时候还同隔壁说过话，后来就睡下了，直到早上有人敲门，你去问他吧。',
];

export const LINES: DialogueLine[] = [
  { speaker: 'detective', text: '占位提问，只占一行。' },
  { speaker: 'someone', text: '占位台词，先铺垫半句。这一句是证词，之后可以拿来对质。', emotion: 'neutral', records: 'sample-statement' },
  { speaker: 'someone', text: '第二句台词换了表情……语气也重了一些！', emotion: 'angry' },
  { speaker: 'narrator', text: '旁白的墨色淡一些，前面没有「答」字。', emotion: 'shock' },
  {
    speaker: 'someone', emotion: 'neutral',
    text: '这一段特别长，用来检查纸面放不下的时候会怎样：文字写到哪里，纸就跟着卷到哪里，边缘淡出，已经写过的部分可以用手指拨回来看。占位文字继续往下写，再写一行，再写一行，直到超过纸面能放下的高度为止，最后这里才算说完。',
  },
];

export const TITLE = '第二幕';
export const BEATS = [
  { text: '占位旁白，第一句，画面慢慢推近。', scene: 0 },
  { text: '占位旁白，第二句长一些，用来看清换行以后字幕还是在黑边里，不会压到画面上。' },
  { text: '有人开口说话的时候，名字写在前面。', speaker: '某人', person: 0 },
  { text: '另一个人接话，也是交叉淡化。', speaker: '另一人', person: 1 },
  { text: '换一张画，交叉淡化。', scene: 1 },
  { text: '最后一句落在黑场上。', scene: null },
];
