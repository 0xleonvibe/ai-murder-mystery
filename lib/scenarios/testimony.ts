// What a character can say by now. Whoever plays it reads it in the script, and an NPC goes by it.

import type { Character, PreparedLine, Scenario, Testimony } from '@/types/game';

import { clueNameOf } from '../clues.ts';

/** What is known to whoever listens. */
export interface Known {
  /** The clue round that is open. */
  round: number;
  /** Whether they have a clue, or have heard a line, by its id. */
  has: (id: string) => boolean;
}

/** What has broken a claim. */
export const breakersOf = ({ brokenBy = [] }: PreparedLine, { has }: Known): string[] => brokenBy.filter(ids => ids.every(has)).flat();

export const isBroken = (line: PreparedLine, known: Known): boolean => breakersOf(line, known).length > 0;

/**
 * The lines that make sense by now. A claim only falls by what lies on the `table`: nobody gives way to a clue in a pocket.
 * But then it falls at once, even if nobody could have heard it yet.
 */
export function openLines(lines: PreparedLine[], known: Known, table = known): PreparedLine[] {
  const isOpen = (line: PreparedLine): boolean => {
    const { availableInRound, needs, after } = line;
    const isReady = (availableInRound <= known.round && needs.every(known.has)) || isBroken(line, table);
    return isReady && (after === undefined || lines.some(other => other.id === after && isOpen(other) && isBroken(other, table)));
  };
  return lines.filter(isOpen);
}

/**
 * The lie that is taken back when `line` has fallen. Where one lie follows another and both have fallen, that is the last of
 * them: the first retreat only tells the next lie, and everybody could see that it is one.
 */
export function lastLie(line: PreparedLine, fallen: PreparedLine[]): PreparedLine {
  // An answer that says the same as a claim is taken back in the same words.
  const isThis = (other: PreparedLine): boolean => other === line || (line.retreat !== undefined && other.retreat === line.retreat);
  const next = fallen.find(({ after, retreat }) => after && retreat && fallen.some(other => other.id === after && isThis(other)));
  return next ? lastLie(next, fallen) : line;
}

/**
 * The same for a player, who knows all the own lies from the beginning. Without `known` it is all there is to say, for when
 * nothing has to be hidden any more.
 */
export function testimonyOf({ introduction, knowledge = [], lines = [], testimony }: Character, { locations }: Scenario, known?: Known): Testimony {
  if (testimony) return { introduction, knowledge, later: [], ...testimony, claimed: testimony.claimed.map(text => ({ texts: [text] })) };
  const names = new Map(locations.flatMap(({ name: foundAt, clues }) => clues.map(clue => [clue.id, clueNameOf({ ...clue, foundAt })])));
  const open = (known ? openLines(lines, known) : lines).filter(({ isClaim }) => !isClaim);
  /** The clues that a line has to wait for: those that it is about, or what breaks the lie before it. */
  const cluesBefore = ({ needs, after }: PreparedLine): string[] => {
    const lie = lines.find(({ id }) => id !== undefined && id === after);
    return [...needs, ...(lie?.brokenBy?.find(ids => !known || ids.every(known.has)) ?? [])];
  };
  const claims = Map.groupBy(lines.filter(({ isClaim }) => isClaim), ({ text, retreat }) => retreat ?? text);
  return {
    introduction, knowledge,
    open: open.filter(({ needs, after }) => !needs.length && !after).map(({ text }) => text),
    later: open.filter(({ needs, after }) => needs.length || after).map(line => ({ text: line.text, clues: [...new Set(cluesBefore(line))].flatMap(id => names.get(id) ?? []) })),
    claimed: [...claims.values()].map(group => ({ texts: group.map(({ text }) => text), retreat: group[0].retreat })),
    admitted: [],
  };
}
