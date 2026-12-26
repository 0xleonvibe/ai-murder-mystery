const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });

/** Two pieces, `|` between them, that no row may end between: 停住|的, 日志|》, 《|航海, 9:|40, A-|3, 3|号. */
const BOUND = /\|[的了着过地得们里\p{Pe}\p{Pf}\p{Po}\p{Pd}]|[\p{Ps}\p{Pi}]\||(?:\d[:：]|\p{Pd})\|\d|(?<![:：]\d?)\d\|\p{L}$/u;
/** Ends a phrase: what follows begins something new. So it does after a time. */
const ENDS = /[的\p{Pe}\p{Pf}\p{Po}\p{Pd}]$|[:：]\d+$/u;
/** A letter of its own that belongs to what follows it, and not to what is before. */
const LEADS = /^[被从在和与跟是才只也都就又再不没很最更每各某这那]$/u;
/** Letters. Whatever is put together from more would have to be divided again in a narrow place. */
const LONGEST = 5;

/** A number counts as one. */
const lettersOf = (text: string) => text.match(/\d+|[\p{L}\p{N}]/gu)?.length ?? 0;

/** The pieces of a name that ought to stay whole. */
export function wordsOf(name: string): string[] {
  // 客栈·后院, or a foreign name: the dot comes first, and what is short enough is not divided anywhere else.
  const parts = name.split(/(?<=·)/u);
  return parts.length === 1 ? divide(name) : parts.flatMap(part => (lettersOf(part) > LONGEST ? divide(part) : part));
}

/**
 * The dictionary of the browser knows common words, and leaves the letters of all others on their own. Several of these in
 * a row are a word that it does not know, and one that is left over belongs to its neighbour: 登记|簿, 旧|照片.
 */
function divide(text: string): string[] {
  const pieces: string[] = [];
  let spelt = false; // what the last piece is made of so far: letters on their own
  for (const { segment } of segmenter.segment(text)) {
    const last = pieces.at(-1) ?? '', isLetter = lettersOf(segment) <= 1;
    const isBound = BOUND.test(`${last}|${segment}`);
    if (last && (isBound || (spelt && isLetter && !ENDS.test(last) && lettersOf(last) < LONGEST))) pieces[pieces.length - 1] += segment;
    else {
      pieces.push(segment);
      spelt = true;
    }
    spelt &&= isLetter;
  }
  const words: string[] = [];
  pieces.forEach((piece, i) => {
    const last = words.at(-1) ?? '', before = words.at(-2);
    const opens = lettersOf(last) === 1 && (!before || ENDS.test(before) || LEADS.test(last));
    const closes = lettersOf(piece) === 1 && !LEADS.test(piece) && (i === pieces.length - 1 || !ENDS.test(last));
    if (last && (opens || closes) && lettersOf(last + piece) <= LONGEST) words[words.length - 1] += piece;
    else words.push(piece);
  });
  return words;
}

/**
 * A word in pieces. Every other one, beginning with the second, is never divided: a mark and the letter before it, so that
 * no row begins with a dot or a bracket, and a short code, which the browser would divide after its hyphen.
 */
export const unbroken = (word: string): string[] => word.split(/([\p{Script=Latin}\p{N}]{1,6}(?:\p{Pd}[\p{Script=Latin}\p{N}]{1,6})+|.[\p{Pe}\p{Pf}\p{Po}\p{Pd}]+$)/u);

/** Letters in the longest row, when a name is set in so many rows and none of its words is divided. */
export function rowOf(name: string, rows: number): number {
  const words = wordsOf(name).map(word => [...word].length);
  const fits = (row: number) => {
    let taken = 1, at = 0;
    for (const length of words) {
      if (at + length > row) { taken++; at = 0; }
      at += length;
    }
    return taken <= rows;
  };
  let row = Math.max(Math.ceil([...name].length / rows), ...words);
  while (!fits(row)) row++;
  return row;
}
