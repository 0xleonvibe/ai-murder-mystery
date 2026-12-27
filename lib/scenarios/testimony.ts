// What a character can say by now. Whoever plays it reads it in the script, and an NPC goes by it.

import type { Character, PreparedLine, Testimony } from '@/types/game';

/** What is known to whoever listens. */
export interface Known {
  /** The clue round that is open. */
  round: number;
  /** Whether they have a clue, or have heard a line, by its id. */
  has: (id: string) => boolean;
}

export const isBroken = ({ brokenBy = [] }: PreparedLine, { has }: Known): boolean => brokenBy.some(ids => ids.every(has));

/** The lines that make sense by now. A claim only falls by what lies on the `table`: nobody gives way to a clue in a pocket. */
export function openLines(lines: PreparedLine[], known: Known, table = known): PreparedLine[] {
  const isOpen = ({ availableInRound, needs, after }: PreparedLine): boolean =>
    availableInRound <= known.round && needs.every(known.has) && (after === undefined || lines.some(line => line.id === after && isOpen(line) && isBroken(line, table)));
  return lines.filter(isOpen);
}

/** The same for a player. Without `known` it is all there is to say, for when nothing has to be hidden any more. */
export function testimonyOf({ introduction, knowledge = [], lines = [], testimony }: Character, known?: Known): Testimony {
  if (testimony) return { introduction, knowledge, ...testimony, claimed: testimony.claimed.map(text => ({ text })) };
  const open = known ? openLines(lines, known) : lines;
  return {
    introduction, knowledge,
    open: open.filter(({ isClaim }) => !isClaim).map(({ text }) => text),
    claimed: open.filter(({ isClaim }) => isClaim).map(({ text, retreat }) => ({ text, retreat })),
    admitted: [],
  };
}
