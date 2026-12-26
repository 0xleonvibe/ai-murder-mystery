// Searching for clues, and laying them on the table. Public clues are there for everybody as soon as somebody finds them.
// Private ones go into the notebook of the finder, who may show them later.

import type { ChatMessage, Clue, GamePhase, InvestigationLocation, Room, Scenario } from '@/types/game';

import { Refusal } from '../room/errors.ts';
import { FLOWS } from './flow.ts';
import { weighClues } from './memory-manager.ts';
import { requirePhase } from './phase-gate.ts';
import { getPhaseConfig } from './phase-manager.ts';
import { systemMessage } from './system-message.ts';
import { sayAloud } from './table-talk.ts';

const isSearch = (phase: GamePhase): boolean => getPhaseConfig(phase).allowsInvestigation;

/**
 * The clue round that is open by now: the first one until the second search begins, and so on. The last search of a
 * flow opens every round, so that a flow with a single search (quick) still leads to all clues.
 */
export function openRound(room: Room, scenario: Scenario): number {
  const sequence = room.phaseSequence ?? FLOWS.standard;
  const begun = sequence.slice(0, sequence.indexOf(room.currentPhase) + 1).filter(isSearch).length;
  if (begun < sequence.filter(isSearch).length) {
    return Math.max(1, begun);
  }
  return Math.max(begun, ...scenario.locations.flatMap(location => location.clues.map(clue => clue.availableInRound)));
}

/** The places the players know by now. One where everything belongs to a later round would give away what is coming. */
export function openLocations(room: Room, scenario: Scenario): InvestigationLocation[] {
  const round = openRound(room, scenario);
  return scenario.locations.filter(
    location => location.clues.length === 0 || location.clues.some(clue => clue.availableInRound <= round),
  );
}

/**
 * How often each player may search within one phase, whatever a search turns up. Between them the players can get to every
 * open place, so a small party does not lose the case for want of hands.
 */
export function searchesEach(room: Room, scenario: Scenario): number {
  return Math.max(2, Math.ceil(openLocations(room, scenario).length / Math.max(1, room.players.length)));
}

const searchKey = (room: Room, playerId: string): string => `${playerId}:${room.currentPhase}`;

/** The places this player has searched since the phase began, one entry for every search. */
export const searchesOf = (room: Room, playerId: string): string[] => room.searches?.[searchKey(room, playerId)] ?? [];

interface Search {
  room: Room;
  result: { locationName: string; round: number; newlyFound: Clue[] };
}

/** Searches a place. The player finds what is open by now, and what a clue leads to that the player knows of already. */
export function investigateRoom(room: Room, scenario: Scenario, playerId: string, locationId: string): Search {
  requirePhase(room, 'allowsInvestigation');
  // A place that is not open yet gets the same answer as one that does not exist.
  const location = openLocations(room, scenario).find(({ id }) => id === locationId);
  if (!location) throw new Refusal('not_available', '没有这个地方。');

  const before = searchesOf(room, playerId);
  if (before.length >= searchesEach(room, scenario)) throw new Refusal('not_available', '这一轮能搜的次数用完了，等大家搜完再讨论。');

  const round = openRound(room, scenario);
  const notebook = room.discoveredClues[playerId] ?? [];
  const own = new Set(notebook.map(({ id }) => id));
  const onTable = new Set(room.publicClues.map(({ id }) => id));
  const newlyFound = location.clues
    .filter(({ availableInRound, prerequisite }) =>
      availableInRound <= round && (prerequisite === undefined || own.has(prerequisite) || onTable.has(prerequisite)))
    .filter(({ id, type }) => !own.has(id) && !(type === 'public' && onTable.has(id)))
    .map(clue => ({ ...clue, foundBy: playerId, foundAt: location.name }));

  const forAll = newlyFound.filter(({ type }) => type === 'public');
  const place = location.name;
  const lines = forAll.map(({ id, content }) => systemMessage(content, { kind: 'found', clueId: id, place }));
  const hasCompany = Object.values(room.characterControl).filter(({ kind }) => kind === 'human').length > 1;
  if (hasCompany && forAll.length < newlyFound.length) {
    // The others notice, but not what it is, nor how much, nor who has it. To the finder, toPublicMessage says something else.
    lines.push(systemMessage(`有人在「${place}」里似乎发现了什么线索…`, { kind: 'note', place, playerId }));
  }
  return {
    room: {
      ...layOut(room, scenario, forAll, lines),
      discoveredClues: { ...room.discoveredClues, [playerId]: [...notebook, ...newlyFound] },
      searches: { ...room.searches, [searchKey(room, playerId)]: [...before, locationId] },
    },
    result: { locationName: place, round, newlyFound },
  };
}

/** Shows everybody a clue out of the player's own notebook. Nothing happens when it is on the table already. */
export function presentClue(room: Room, scenario: Scenario, playerId: string, clueId: string): Room {
  requirePhase(room, 'allowsChat');
  const clue = room.discoveredClues[playerId]?.find(({ id }) => id === clueId);
  if (!clue) throw new Refusal('not_available', '你手里没有这条线索。');
  if (room.publicClues.some(({ id }) => id === clueId)) return room;

  const by = room.players.find(({ id }) => id === playerId)?.publicId;
  return layOut(room, scenario, [clue], [systemMessage(clue.content, { kind: 'shown', clueId, by })]);
}

/** Clues on the table are read by every NPC. */
function layOut(room: Room, { characters }: Scenario, clues: Clue[], messages: ChatMessage[]): Room {
  const characterMemories = Object.fromEntries(Object.entries(room.characterMemories).map(([id, memory]) => [id, weighClues(memory, clues, characters)]));
  return sayAloud({ ...room, publicClues: [...room.publicClues, ...clues], characterMemories }, ...messages);
}
