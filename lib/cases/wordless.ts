// The real cases without their words, switched on with MM_WORDLESS=1: the same pictures, amounts and lengths, but every
// Chinese character is replaced. Whoever works on the screens sees what players get and learns nothing about the story.
// Development only.

const ORDINALS = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥';
const LABEL = '示例占位名称文字';
const PROSE = '这一段是用来检查排版的占位文字读起来有正常句子的长度和停顿但是没有任何内容也不会透露案情换一行再看看标点和字距是否合适';

const HAN = /\p{Script=Han}/u;
const WORDS = /\d{1,2}[:：]\d{2}|\d|\p{Script=Han}/gu;

/** `place` tells the entries of a list apart. */
export function wordless<T>(value: T, place = 0): T {
  if (typeof value === 'string') return replaceWords(value, place) as T;
  if (Array.isArray(value)) return value.map((entry, i) => wordless(entry, i)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, wordless(entry, place)])) as T;
  return value;
}

/** Punctuation and line breaks stay where they are. Text without Chinese is an id or a time. */
function replaceWords(text: string, place: number): string {
  if (!HAN.test(text)) return text;
  const isLabel = text.length <= LABEL.length && !/[^\p{Script=Han}]/u.test(text);
  const source = isLabel ? LABEL.slice(0, text.length - 1) + ORDINALS[place % ORDINALS.length] : PROSE;
  let next = isLabel ? 0 : place * 7;
  return text.replace(WORDS, found => {
    if (found.length > 1) return '20:15'.slice(-found.length);
    return HAN.test(found) ? source[next++ % source.length] : '8';
  });
}
