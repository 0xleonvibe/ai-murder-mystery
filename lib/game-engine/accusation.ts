// What the players say, as far as the wording tells: whom they name and accuse, and what they ask for. It is right in the
// plain cases only. Nothing worse comes of a mistake than an NPC that suspects the wrong one, or has nothing to answer.

import type { Character } from '@/types/game';

import { normalise } from '../case-engine/matching.ts';

type Person = Pick<Character, 'id' | 'name'>;

/** What somebody is called at the table: 顾长安, or just 长安. */
const callsOf = ({ name }: Person): string[] => (/^\p{Script=Han}{3,4}$/u.test(name) ? [name, name.slice(-2)] : [name]);

export const isNamedIn = (words: string, person: Person): boolean => callsOf(person).some(call => words.includes(call));

/** Whether somebody is spoken to by name: 乙，你认识丙吗？ */
export const isCalledIn = (words: string, person: Person): boolean =>
  callsOf(person).some(call => placesOf(call, words).some(({ from, to }) => /(^|[\p{P}\s])$/u.test(words.slice(0, from)) && /^([，,、：:\s]|你|您)/u.test(words.slice(to))));

const CHARGE = new RegExp([
  // 见过凶手 and 凶手是从窗户进来的 say nothing against anybody.
  '[是像][^，,是]{0,3}凶手', '凶手[^，,是]{0,4}是(?![从在怎什如为])', '(?<!(?:看到|看见|见到|见过|发现|遇到|碰到|有)[^，,]{0,4})可疑',
  '嫌疑', '怀疑', '指认', '撒谎', '说谎', '骗人', '骗我', '骗大家', '隐瞒', '瞒着', '没说实话', '不老实', '心虚', '狡辩', '有问题', '有鬼',
  '(?<!被[^，,]{0,2})杀[了的]', '(?<!被[^，,]{0,2})害[了死]', '偷[了的走]', '干的', '下的手', '下的毒', '动的手', '作案(?!时间|地点|现场|工具|手法|过程|动机)',
].join('|'), 'gu');
/** 甲怀疑乙: these are about the one after them. The others are about the one before: 甲在撒谎. */
const POINTS_AHEAD = /^(怀疑|指认|凶手)/u;
/** 你怀疑我: what somebody thinks, not what they have done. */
const THEIR_DOUBT = /[你您](?!们)[^，,]{0,6}(怀疑|指认)$/u;
/** With these, a charge is only a question. */
const LEFT_OPEN = /谁|哪个|哪位|吗|是不是|有没有/u;
/** It is not one person who is asked this. */
const ASKS_AROUND = /谁|哪个|哪位|什么人|有人|你们|大家|各位/u;
/** At the end of what comes before the charge and the name, whichever is the later one: 乙不（是凶手）, 凶手不是（乙）. */
const DENIAL = /([不没未无]|非(?!常))[^，,]{0,4}$|不(觉得|认为|相信|信|可能)[^，,]*$|别(怀疑|指认)$/u;

const sentencesOf = (words: string): string[] => words.replaceAll('不得不', '').split(/[。！？!?；;\n]/u);

/** The ids of those who are accused. Whoever asks a question or defends somebody accuses nobody. */
export const accusedIn = (words: string, cast: readonly Person[]): string[] => chargedIn(sentencesOf(words).filter(sentence => !LEFT_OPEN.test(sentence)), cast);

/** The same, and those who are asked whether they have done it: 是不是乙杀了人？ They will want to answer to that. */
export const confrontedIn = (words: string, cast: readonly Person[]): string[] =>
  chargedIn(sentencesOf(words).filter(sentence => !ASKS_AROUND.test(sentence)).map(sentence => sentence.replaceAll('是不是', '是').replaceAll('有没有', '有')), cast);

/** Whether the words are for one person, as far as they tell. */
export const isDirect = (words: string): boolean => /[你您](?!们)/u.test(words);

// ───────────────────────── questions ─────────────────────────

export const isQuestion = (words: string): boolean => /[?？]|[吗呢]|什么|怎|为何|谁|哪|几[点时个]|多少|是不是|有没有/u.test(words);

/** Whether it is for everybody, and not just for whoever has spoken last. */
export const isForAll = (words: string): boolean => ASKS_AROUND.test(words);

/** Whether they ask who has done it: 你怀疑谁？凶手是谁？ */
export const asksWhom = (words: string): boolean => sentencesOf(words).some(sentence => /谁|哪个|哪位/u.test(sentence) && sentence.search(CHARGE) >= 0);

const WHEREABOUTS = /([你您]们?|大家|各位)[^，,。？?把将的]{0,8}(在哪|[去到]了?哪|[做干][些了]?什么(?!的)|几点)/u;
const THAT_TIME = /[昨当那今][天日晚夜]|当时|那时|那会儿|案发|出事|事发|听[见到]|[看瞧撞]见|看到|注意到|动静|声响|响动|不在场|证明/u;
const WHO_YOU_ARE = /[你您](是谁|是什么人|叫什么|靠什么)|[做干]什么的|什么来[历头]|(介绍|[说讲谈聊]{2})(一下)?[你您]?自己|([为凭]什么|怎么)[^，,。？?]{0,4}[来在][这此]/u;
/** What somebody wants to hear of who names nobody: of that evening, or of whoever is asked. */
export function subjectsOf(words: string): ('event' | 'self')[] {
  if (!isQuestion(words) && !/[说讲谈聊]{2}|介绍/u.test(words)) return [];
  const rest = words.replace(/「[^」]*」/gu, ''); // the name of a clue is no question
  return [...(WHEREABOUTS.test(rest) || THAT_TIME.test(rest) ? ['event' as const] : []), ...(WHO_YOU_ARE.test(rest) ? ['self' as const] : [])];
}

const WHAT_OF_ME = /(看|觉得|认为|认识|了解|信|恨|怪|怕|喜欢|讨厌|怀疑)我(?!们|说)|我(们|[跟和同][你您])[^，,。？?]{0,6}(关系|熟|认识|仇|过节|交情)/u;
const WHO_I_AM = /(我是|我叫|在下).{0,2}$/u;
/** Whether somebody asks what the others think of them: 你怎么看我？ Their own name does as well, unless they only say who they are: 我是顾长安。 */
export const isAboutSpeaker = (words: string, speaker: Person): boolean =>
  (isQuestion(words) && WHAT_OF_ME.test(words)) || callsOf(speaker).some(call => placesOf(call, words).some(({ from }) => !WHO_I_AM.test(words.slice(0, from))));

const FILLER = /你们?|您|大家|各位|还|都|也|再|先|那|嗯|好|倒是|到底|究竟|另外|接着|继续|知道|记得|想起来?|[想看]法|线索|情况|补充|发现|有|没|了|些|点|什么|怎么|别的|其他|其它|要|想|可以|能|说|讲|谈|聊|看|觉得|吧|吗|呢|啊|的|一/gu;
/** Whether they ask for nothing in particular: 乙二，你还知道些什么？说说看吧。 */
export const isInvitation = (words: string, cast: readonly Person[]): boolean => !normalise(withoutNames(words, cast)).replace(FILLER, '');

/** The words without the names of whoever they are for. */
export const withoutNames = (words: string, people: readonly Person[]): string => people.flatMap(callsOf).reduce((rest, call) => rest.replaceAll(call, ''), words);

// ───────────────────────── charges ─────────────────────────

function chargedIn(sentences: string[], cast: readonly Person[]): string[] {
  return [...new Set(sentences.flatMap(sentence => {
    const names = cast.flatMap(person => callsOf(person).flatMap(call => placesOf(call, sentence).map(place => ({ ...place, id: person.id }))));
    return [...sentence.matchAll(CHARGE)].flatMap(({ 0: charge, index }) => {
      const name = nearestTo(charge, index, names);
      if (!name || DENIAL.test(sentence.slice(0, Math.max(index, name.from)))) return [];
      const isTheirDoubt = name.from < index && (THEIR_DOUBT.test(sentence.slice(0, index + charge.length)) || /^(怀疑|指认)我/u.test(sentence.slice(index)));
      return isTheirDoubt ? [] : [name.id];
    });
  }))];
}

interface Place {
  from: number;
  to: number;
}

function placesOf(word: string, sentence: string): Place[] {
  const places: Place[] = [];
  for (let from = sentence.indexOf(word); from >= 0; from = sentence.indexOf(word, from + 1)) places.push({ from, to: from + word.length });
  return places;
}

/** The name that a charge is about, when there are several. */
function nearestTo<T extends Place>(charge: string, index: number, names: T[]): T | undefined {
  const pointsAhead = POINTS_AHEAD.test(charge);
  const distance = ({ from, to }: Place): number => (from > index ? from - index - charge.length + (pointsAhead ? 0 : 0.5) : index - to + (pointsAhead ? 0.5 : 0));
  return [...names].sort((a, b) => distance(a) - distance(b))[0];
}
