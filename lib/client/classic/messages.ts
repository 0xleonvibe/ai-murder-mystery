// What is said at the table, and what the clues there are called.

import type { ImageAsset } from '@/types/case';
import type { ClueView, PlayerRoomView, PublicMessage } from '@/types/game';

import { readClueText } from '../../clues.ts';

/** What stands on a tag: a name to call it by, and what there is to know. */
export interface Clue {
  id: string;
  title: string;
  text: string;
  place?: string;
  picture?: ImageAsset;
}

/** A clue without a name is called after the place where it was found. */
export function readClue({ id, content, foundAt: place, picture }: Omit<ClueView, 'type'>): Clue {
  const { name, text } = readClueText(content);
  return { id, title: name ?? (place ? `${place}的线索` : '一条线索'), text, place, picture };
}

export type Entry =
  | { kind: 'speech'; id: string; characterId: string; text: string; mine: boolean }
  /** Read out by whoever runs the game. */
  | { kind: 'narration'; id: string; text: string }
  /** Laid on the table for everybody: found in public, or shown by the character of this name. */
  | { kind: 'clue'; id: string; clue: Clue; shownBy?: string }
  /** What the others could not help noticing. */
  | { kind: 'note'; id: string; text: string };

/** A message at the table, as the player of this view reads it. */
export function readMessage(message: PublicMessage, { room, scenario, you }: PlayerRoomView): Entry {
  const { id, role, content, characterId = '', kind, clueId = id, place, by } = message;
  if (role === 'npc' || role === 'player') return { kind: 'speech', id, characterId, text: content, mine: message.authorPublicId === you.publicId };
  if (kind !== 'found' && kind !== 'shown') return { kind: kind ?? 'narration', id, text: content };

  const seat = room.players.find(({ publicId }) => publicId === by)?.assignedCharacterId;
  const shownBy = kind === 'shown' ? scenario.characters.find(character => character.id === seat)?.name ?? '有人' : undefined;
  return { kind: 'clue', id, clue: readClue({ id: clueId, content, foundAt: place }), shownBy };
}

/** The recorded messages and those that came in ahead of the record, each of them once and in order. */
export function merge(recorded: readonly PublicMessage[], live: readonly PublicMessage[]): PublicMessage[] {
  const byId = new Map([...recorded, ...live].map(message => [message.id, message]));
  return [...byId.values()].sort((a, b) => a.timestamp - b.timestamp);
}
