import type { CardView } from '@/types/case';

/** Neutral filler for the gallery, once as short and once as long as a case may ever write it. */
export const SAMPLES = {
  short: {
    case: '占位案', nextCase: '占位案一', caseSub: '占位副题，一行为宜', person: '沈某', role: '管家', place: '书房', found: '寻得二，共三',
    evidence: '酒杯', brief: '占位描述，写第一眼看见的样子，两行为宜。',
    line: '占位台词，先铺垫半句。', kept: '这一句是证词，之后可以拿来对质。',
  },
  long: {
    case: '占位案名一共写满十二字', nextCase: '占位案名写满八字', caseSub: '占位副题，写得比平时长一些', person: '占位姓名·奥古斯特二世', role: '旅馆经理兼临时厨师', place: '二楼走廊尽头的储藏室', found: '寻得十一，共十三',
    evidence: '沾着蜡油的半张旧船票存根', brief: '占位描述，写第一眼看见的样子。这里故意写得长一些，差不多有七十个字，用来看清标签在字多的时候怎样排版，会不会挤到下面的撕票，也看看滚动时的边缘。',
    line: '占位台词，这一回故意写到七十个字上下，先铺垫一句，再转到正题，看看笔录在字多的时候怎样换行，', kept: '然后落到这一句证词，之后可以拿来对质。',
  },
} as const;

export type Sample = (typeof SAMPLES)['short' | 'long'];

export const CARDS: CardView[] = [
  { id: 'ev_01', kind: 'evidence', title: '酒杯', brief: '倒在桌上，杯沿有一点粉末。' },
  { id: 'st_01', kind: 'statement', title: '占位证词，和真实案件里的差不多长：那天晚上我一直在厨房，听见楼上有人走动，灯灭以后才出来。', brief: '沈某' },
  { id: 'ev_02', kind: 'evidence', title: '断掉的表带', brief: '搭扣向外弯着。' },
  { id: 'fa_01', kind: 'fact', title: '灯是十点以后才灭的', brief: '两处时间对得上，灯灭在十点以后。' },
  { id: 'st_02', kind: 'statement', title: '占位证词，写得长一些，差不多七十个字，用来看清撕下来的纸条能不能放下一整段话。前半句说在哪里，后半句说见到了谁，最后再补上一句关于时间的话。', brief: '占位姓名·奥古斯特二世', broken: true },
  { id: 'ev_03', kind: 'evidence', title: '沾着蜡油的半张旧船票存根', brief: '日期被撕掉了一半。' },
  { id: 'fa_02', kind: 'fact', title: '钥匙有两把，其中一把从来没有登记过', brief: '登记簿只写了一把。' },
  { id: 'st_03', kind: 'statement', title: '不记得了。', brief: '周某' },
  { id: 'ev_04', kind: 'evidence', title: '值班簿', brief: '十一点那一行是后来补的。' },
  { id: 'ev_05', kind: 'evidence', title: '火柴盒', brief: '里面少了三根。' },
  { id: 'ev_06', kind: 'evidence', title: '半截蜡烛', brief: '烧得比别的快。' },
];
