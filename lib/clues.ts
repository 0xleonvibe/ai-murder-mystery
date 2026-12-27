import type { Clue } from '@/types/game';

/** The clues that somebody has to know of before this one can be found. */
export const prerequisitesOf = ({ prerequisite = [] }: Pick<Clue, 'prerequisite'>): string[] => [prerequisite].flat();

// Most clues begin with their name: 「名称：正文」.

const NAME = /^([^：:，。！？\n]{1,16})[：:]\s*/;

/** Takes a clue apart. Without a name, `text` is all of it. */
export function readClueText(content: string): { name?: string; text: string } {
  const start = NAME.exec(content);
  const text = start ? content.slice(start[0].length) : content;
  // A name and nothing after it is not a name.
  return start && text.trim() ? { name: start[1], text } : { text: content };
}

/** What everybody calls it. The app says the same of a clue without a name. */
export const clueNameOf = ({ content, foundAt }: Pick<Clue, 'content' | 'foundAt'>): string => readClueText(content).name ?? (foundAt ? `${foundAt}的线索` : '那条线索');
