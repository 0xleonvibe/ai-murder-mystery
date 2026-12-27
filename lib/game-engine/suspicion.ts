// What speaks against somebody at the table of a classic game, and whom an NPC suspects for it. It goes by what everybody
// there can check, and never by who has done it: the innocent have claims that break as well.

import type { Character, Clue, PreparedLine, Room, Scenario } from '@/types/game';

import { readClueText } from '../clues.ts';
import { isBroken, openLines } from '../scenarios/testimony.ts';
import type { Known } from '../scenarios/testimony.ts';
import { accusedIn, isNamedIn } from './accusation.ts';
import { lot } from './lot.ts';
import { openRound } from './room-investigation.ts';

// ───────────────────────── what the table knows ─────────────────────────

const hasSaid = ({ groupChatHistory }: Room, characterId: string, text?: string): boolean =>
  text !== undefined && groupChatHistory.some(line => line.characterId === characterId && line.content.includes(text));

/** What everybody has: the clues on the table, and what a character has said in the words of the script. */
export function tableOf(room: Room, scenario: Scenario): Known {
  const clues = new Set(room.publicClues.map(({ id }) => id));
  const isSaid = (id: string): boolean => scenario.characters.some(({ id: speaker, lines = [] }) => lines.some(line => line.id === id && hasSaid(room, speaker, line.text)));
  return { round: openRound(room, scenario), has: id => clues.has(id) || isSaid(id) };
}

/** What one player has: the same, and what is in the own notebook. */
export function knownTo(room: Room, scenario: Scenario, playerId: string): Known {
  const table = tableOf(room, scenario);
  const own = new Set(room.discoveredClues[playerId]?.map(({ id }) => id));
  return { ...table, has: id => own.has(id) || table.has(id) };
}

// ───────────────────────── what speaks against somebody ─────────────────────────

/** A clue on the table that somebody has to answer for. */
export interface Matter {
  characterId: string;
  clue: Clue;
  clueName: string;
  /** It disproves something that they have said. Otherwise it only names them. */
  isDisproof: boolean;
  /** A player has made something of it: has shown it, or named the two together. */
  isPointedOut: boolean;
  /** Has been asked about, or taken back already: there is nothing left to ask. */
  isSettled: boolean;
}

/** A clue that names more people than this points to none of them. */
const NAMED_AT_MOST = 2;

/** Every clue on the table that has broken a claim, with the one whose claim it was. In the order of the cast, the clues as they came. */
export function mattersOf(room: Room, scenario: Scenario): Matter[] {
  const { characters } = scenario;
  const table = tableOf(room, scenario);
  const breakerOf = ({ brokenBy = [] }: PreparedLine): Clue | undefined => {
    const breaks = brokenBy.filter(ids => ids.every(table.has)).map(([first]) => first);
    return room.publicClues.find(({ id }) => breaks.includes(id));
  };
  return characters.flatMap(person => {
    const { lines = [] } = person;
    const fallen = openLines(lines, table).filter(line => isBroken(line, table));
    // Whoever brings a script along may not have said what breaks the claims of somebody. Then it counts what names them.
    const isExplicit = lines.some(({ brokenBy }) => brokenBy);
    const clues = room.publicClues.filter(clue => (isExplicit ? fallen.some(line => breakerOf(line) === clue) : isAbout(clue, person, characters)));
    return clues.map((clue): Matter => {
      const clueName = nameOf(clue);
      const remarks = room.groupChatHistory.filter(({ characterId, content }) => characterId && characterId !== person.id && content.includes(clueName) && isNamedIn(content, person));
      const isShown = room.groupChatHistory.some(({ kind, clueId }) => kind === 'shown' && clueId === clue.id);
      const retreats = fallen.filter(line => breakerOf(line) === clue).flatMap(({ retreat }) => retreat ?? []);
      return {
        characterId: person.id, clue, clueName, isDisproof: isExplicit,
        isPointedOut: isShown || remarks.some(({ role }) => role === 'player'),
        isSettled: remarks.length > 0 || (retreats.length > 0 && retreats.every(retreat => hasSaid(room, person.id, retreat))),
      };
    });
  });
}

function isAbout({ content }: Clue, { name }: Character, characters: Character[]): boolean {
  return content.includes(name) && characters.filter(other => content.includes(other.name)).length <= NAMED_AT_MOST;
}

/** What everybody calls it. The app says the same of a clue without a name. */
const nameOf = ({ content, foundAt }: Clue): string => readClueText(content).name ?? (foundAt ? `${foundAt}的线索` : '那条线索');

// ───────────────────────── whom an NPC suspects ─────────────────────────

/** What it counts that a clue has broken a claim, and more once a player has pointed that out. */
const FALLEN = 1;
const POINTED_OUT = 2;
/** What it counts that a player accuses somebody, and more when there is such a clue on the table. */
const ACCUSED = 1;
const ACCUSED_FOR_A_REASON = 3;
/** Nobody trusts whoever points at them. */
const ACCUSES_ME = 1;
/** How far opinions differ about the same things. */
const HUNCH = 2;

export interface Suspicion {
  characterId: string;
  level: number;
  /** The name of the clue that tells most. Without one, there is only what others say. */
  clueName?: string;
  /** For the model. */
  reasons: string[];
}

/** Those that something speaks against. What the NPCs say to each other changes nothing about it, only what the players do. */
export function suspicionsOf(room: Room, scenario: Scenario, selfId: string): Suspicion[] {
  const { characters } = scenario;
  const matters = mattersOf(room, scenario);
  const charges = room.groupChatHistory.filter(({ role }) => role === 'player').flatMap(({ characterId: by, content }) => accusedIn(content, characters).map(accused => ({ by, accused })));
  return characters.filter(({ id }) => id !== selfId).flatMap(({ id }) => {
    const own = matters.filter(({ characterId }) => characterId === id);
    const pointedOut = own.findLast(({ isPointedOut }) => isPointedOut);
    const accusers = characters.filter(person => person.id !== id && charges.some(({ by, accused }) => by === person.id && accused === id));
    const accusesMe = charges.some(({ by, accused }) => by === id && accused === selfId);
    const level = (pointedOut ? POINTED_OUT : own.length ? FALLEN : 0) + accusers.length * (own.length ? ACCUSED_FOR_A_REASON : ACCUSED) + (accusesMe ? ACCUSES_ME : 0);
    const reasons = [
      ...own.map(({ clueName, isDisproof }) => (isDisproof ? `说过的话和「${clueName}」对不上` : `和「${clueName}」有牵扯`)), ...accusers.map(({ name }) => `${name}当众指认过`), ...(accusesMe ? ['把矛头指向了我'] : []),
    ];
    return level ? [{ characterId: id, level, clueName: (pointedOut ?? own.at(-1))?.clueName, reasons }] : [];
  });
}

/**
 * Whom an NPC suspects most among `suspects`. It keeps to those that something speaks against, and spares whom it would not
 * accuse, as long as there is anybody else. The same things do not tell everyone the same, so each has a hunch besides: by
 * lot, but the same for the whole game, so that they vote for the one they have named. After a tie they think again.
 */
export function primeSuspect(room: Room, scenario: Scenario, self: Character, suspects: Character[]): { suspect: Character } & Partial<Suspicion> {
  const known = suspicionsOf(room, scenario, self.id);
  const suspicionOf = ({ id }: Character): Suspicion | undefined => known.find(({ characterId }) => characterId === id);
  const others = suspects.filter(({ id }) => !self.spares?.includes(id));
  const weigh = (person: Character): number => (suspicionOf(person)?.level ?? 0) + HUNCH * lot(room.id, room.voteRevoteCount ?? 0, self.id, person.id);
  const [suspect] = [others.filter(suspicionOf), others, suspects].find(({ length }) => length)!.toSorted((a, b) => weigh(b) - weigh(a));
  return { suspect, ...suspicionOf(suspect) };
}

// ───────────────────────── how it takes it ─────────────────────────

const CORNERED = '慌乱';
const GUARDED = '戒备';
const CALM = '警惕';

/** Whoever is accused gets nervous, and calms down again when the players speak of something else. */
export function moodOf({ groupChatHistory }: Room, { characters }: Scenario, selfId: string): string {
  const since = groupChatHistory.filter(({ role }) => role === 'player').reverse().findIndex(({ content }) => accusedIn(content, characters).includes(selfId));
  return since === 0 ? CORNERED : since === 1 ? GUARDED : CALM;
}
