// What the other detectives did, in as few words as possible: who, and what kind of thing. What it was stands in the file,
// under a red dot. Several pieces of news become one sentence.

import type { CaseLogEntry, CaseView } from '@/types/case';

import { countOf } from '../numerals.ts';
import { hostOf, selfOf } from './view.ts';

/** How the case got on, the most important first: how many times, and about whom. */
const PROGRESS = {
  break: (times: string, whom?: string) => (whom ? `拆穿了${whom}的${times}句话` : `拆穿了${times}句假话`),
  fact: (times: string) => `想通了${times}件事`,
  link: (times: string) => `连上了${times}个疑问`,
  evidence: (times: string) => `找到${times}样东西`,
  place: (times: string) => `打听到${times}个新地方`,
  statement: (times: string) => `问出${times}句证词`,
};
type Progress = keyof typeof PROGRESS;

/** What changes who is there, or costs everybody something: in this order, and never lost among the progress. */
const OTHERWISE = ['lead', 'again', 'hint', 'miss', 'lost', 'join'] as const;
type Otherwise = (typeof OTHERWISE)[number];

export interface News {
  what: Progress | Otherwise;
  who: string;
  /** 'break': whose words. */
  whom?: string;
  /** 'hint': what it took off the score. */
  cost?: number;
  /** 'lead': the whole sentence. */
  text?: string;
}

/** What fits on the plate of a phone. */
const LONGEST = 16;
/** Whoever has missed more than this gets the sum of it. */
const MANY = 4;
/** In halves of a Chinese character. The last screen leaves less room, next to the way back. */
const NAME_WIDTH = 10, SHORT_NAME_WIDTH = 8;

/** People may sign with long names, and there is one line for everything. */
export function shortened(name: string, longest = NAME_WIDTH): string {
  let width = 0;
  const letters = [...name];
  const end = letters.findIndex(letter => (width += letter < '\u2e80' ? 1 : 2) > longest);
  return end < 0 ? name : `${letters.slice(0, end - 1).join('').trimEnd()}…`;
}

function kindOf({ kind, cardIds = [] }: CaseLogEntry, { stage, evidence }: CaseView): News['what'] | null {
  switch (kind) {
    case 'break': return stage === 'showdown' ? null : 'break'; // the whole room watches the duel
    case 'miss': return stage === 'showdown' ? 'lost' : 'miss';
    case 'deduce': return 'fact';
    case 'link':
    case 'hint': return kind;
    case 'join': return stage === 'briefing' ? null : 'join'; // everybody sees them sign in
    case 'gain': return !cardIds.length ? 'place' : evidence.some(({ id }) => id === cardIds[0]) ? 'evidence' : 'statement';
    case 'stage': return null; // played for everybody
  }
}

/** What the others did between two views. */
export function newsBetween(before: CaseView, now: CaseView): News[] {
  const known = new Set(before.log.map(({ id }) => id));
  const self = selfOf(now.detectives)?.publicId;
  const lead = leadBetween(before, now);
  const news: News[] = lead && !lead.isMine && now.stage !== 'briefing' ? [{ what: 'lead', who: '', text: lead.text }] : [];
  if (now.nextGameBy && !before.nextGameBy) news.push({ what: 'again', who: shortened(now.nextGameBy, SHORT_NAME_WIDTH) });
  for (const entry of now.log) {
    const who = now.detectives.find(({ publicId }) => publicId === entry.byPublicId)?.name;
    const what = kindOf(entry, now);
    if (known.has(entry.id) || entry.byPublicId === self || !who || !what) continue;
    const broken = what === 'break' && now.statements.find(({ id }) => entry.cardIds?.includes(id));
    const whom = broken && now.suspects.find(({ id }) => id === broken.characterId)?.name;
    news.push({ what, who: shortened(who), ...(whom ? { whom } : {}), ...(entry.cost ? { cost: entry.cost } : {}) });
  }
  return news;
}

/**
 * Somebody else leads the room now, because the one before has gone or the owner has come back. `isMine`: this player has
 * the say from now on, or no longer. When everything has been told there is nothing left to lead.
 */
export function leadBetween(before: CaseView, now: CaseView): { text: string; isMine: boolean } | null {
  const was = hostOf(before.detectives), is = hostOf(now.detectives);
  if (!was || !is || was.publicId === is.publicId || now.epilogue?.truth) return null;
  const isMine = is.isSelf || was.isSelf;
  // A deputy who is still there has given it back.
  const isBack = now.detectives.find(({ publicId }) => publicId === was.publicId)?.connected;
  const [gone, name] = [shortened(was.name), shortened(is.name)];
  if (isBack) return { isMine, text: is.isSelf ? '你回来了，继续带队' : `${name}回来了，继续带队` };
  return { isMine, text: is.isSelf ? `${gone}掉线了，先由你带队` : `${gone}掉线了，${name}带队` };
}

export interface Line {
  text: string;
  /** What it is made of. */
  news: News[];
}

/** One line for whatever belongs together. */
export function linesOf(news: readonly News[]): Line[] {
  const isProgress = ({ what }: News) => what in PROGRESS;
  const progress = news.filter(isProgress);
  const others = OTHERWISE.flatMap(what => {
    const same = news.filter(item => item.what === what);
    return same.length ? [{ text: told(what, same), news: same }] : [];
  });
  const got = progress.length ? [{ text: gotOn(progress), news: progress }] : [];
  const lead = others.filter(line => line.news[0].what === 'lead');
  return news.length > MANY && got.length ? [...lead, ...got] : [...others, ...got];
}

function told(what: Otherwise, news: News[]): string {
  const who = everybody(news), times = news.length > 1 ? `${countOf(news.length)}次` : '';
  switch (what) {
    case 'lead': return news[news.length - 1].text ?? '';
    case 'again': return `${who}又开了一局`;
    case 'join': return `${who}加入了调查`;
    case 'hint': return `${who}问了助手${times}，全队 −${news.reduce((sum, { cost = 0 }) => sum + cost, 0)} 分`;
    case 'miss': return times ? `${who}${times}没对上` : `${who}没对上，信誉少一格`;
    case 'lost': return times ? `${who}${times}没驳倒` : `${who}没驳倒，机会少一次`;
  }
}

function gotOn(news: News[]): string {
  const who = everybody(news);
  const parts = (Object.keys(PROGRESS) as Progress[]).flatMap(what => {
    const same = news.filter(item => item.what === what);
    const people = new Set(same.map(({ whom }) => whom));
    return same.length ? [PROGRESS[what](countOf(same.length), people.size === 1 ? same[0].whom : undefined)] : [];
  });
  const isShared = new Set(news.map(item => item.who)).size > 1;
  const whole = `${who}${isShared ? '又' : ''}${parts.join('，')}`;
  if (whole.length <= LONGEST || parts.length === 1) return whole;
  return isShared ? `${who}又有${countOf(news.length)}处进展` : who + parts[0];
}

function everybody(news: readonly News[]): string {
  const names = [...new Set(news.map(({ who }) => who))];
  return names.length > 2 ? `${names[0]}等${countOf(names.length)}人` : names.join('、');
}
