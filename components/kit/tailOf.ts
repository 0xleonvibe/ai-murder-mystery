const SIGN = String.raw`[\p{Script=Latin}\p{N}]`, OPENING = String.raw`[\p{Ps}\p{Pi}]`;
/** A number, a time or a foreign word: whole, or not at all. One that is longer than this has to be divided somewhere. */
const RUN = String.raw`${SIGN}(?:[\p{Script=Latin}\p{N}:：.-]{0,8}${SIGN})?(?!${SIGN})`;
/** What belongs to the letter before it. */
const CLOSES = String.raw`[\p{Pe}\p{Pf}\p{Po}\p{Pd}]* ?`;
/** Not within a number or a foreign word, and not after a mark that opens something. */
const DIVISIBLE = String.raw`(?<!${SIGN}|${OPENING}|${SIGN}[:：.-](?=${SIGN}))`;

/** The last two letters of a paragraph, with every mark that belongs to them and the number or foreign word before them. */
const TAIL = new RegExp(String.raw`${DIVISIBLE}((?:${OPENING}*${RUN}${CLOSES})?(?:${OPENING}*(?:\p{Script=Han}|${RUN})${CLOSES}){2})$`, 'mu');

/** The text in pieces. Every other one, beginning with the second, ends a paragraph and stays on one line. */
export const withTails = (text: string): string[] => text.split(TAIL);

/** Written after a letter, it keeps the next one on the same row. */
const JOINER = '\u2060';

/** The letters of a text that is written out one by one. Those that end a paragraph hold on to each other. */
export const tiedLetters = (text: string): string[] =>
  withTails(text).flatMap((part, i) => [...part].map((letter, at, { length }) => (i % 2 && at < length - 1 ? letter + JOINER : letter)));
