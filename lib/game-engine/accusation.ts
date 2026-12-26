// Whom the players name in what they say, and whom they accuse. It goes by the wording alone, so it is right in the plain
// cases only. Nothing worse comes of a mistake than an NPC that suspects the wrong one.

import type { Character } from '@/types/game';

type Person = Pick<Character, 'id' | 'name'>;

/** What somebody is called at the table: 顾长安, or just 长安. */
const callsOf = ({ name }: Person): string[] => (/^\p{Script=Han}{3,4}$/u.test(name) ? [name, name.slice(-2)] : [name]);

export const isNamedIn = (words: string, person: Person): boolean => callsOf(person).some(call => words.includes(call));

const CHARGE = /凶手|怀疑|可疑|嫌疑|撒谎|说谎|骗人|骗我|骗大家|隐瞒|瞒着|没说实话|不老实|心虚|狡辩|有问题|有鬼|指认|杀了|杀的|干的|下的手|下的毒|作案/gu;
const QUESTION = /谁|哪个|哪位|吗|是不是|有没有/u;
/** At the end of what comes before the charge and the name, whichever is the later one: 乙不是（凶手）, 凶手不是（乙）. */
const DENIAL = /([不没未无]|非(?!常))[^，,]{0,4}$|不(觉得|认为|相信|信|可能)[^，,]*$|别(怀疑|指认)$/u;

/** The ids of those who are accused. Whoever asks a question or defends somebody accuses nobody. */
export function accusedIn(words: string, cast: readonly Person[]): string[] {
  const sentences = words.replaceAll('不得不', '').split(/[。！？!?；;\n]/u).filter(sentence => !QUESTION.test(sentence));
  return [...new Set(sentences.flatMap(sentence => {
    const names = cast.flatMap(person => callsOf(person).flatMap(call => placesOf(call, sentence).map(place => ({ ...place, id: person.id }))));
    return [...sentence.matchAll(CHARGE)].flatMap(({ 0: charge, index }) => {
      const name = nearestTo(charge, index, names);
      return name && !DENIAL.test(sentence.slice(0, Math.max(index, name.from))) ? [name.id] : [];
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

/** Between two names, 怀疑 is about the one after it (甲怀疑乙), and 撒谎 about the one before. */
function nearestTo<T extends Place>(charge: string, index: number, names: T[]): T | undefined {
  const looksAhead = charge === '怀疑' || charge === '指认';
  const distance = ({ from, to }: Place): number => (from > index ? from - index - charge.length + (looksAhead ? 0 : 0.5) : index - to + (looksAhead ? 0.5 : 0));
  return [...names].sort((a, b) => distance(a) - distance(b))[0];
}
