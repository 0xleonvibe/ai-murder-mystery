// The clues of a view, and who knows of them.

import type { ImageAsset } from '@/types/case';
import type { ClueView, PlayerRoomView } from '@/types/game';

import type { Clue } from './messages.ts';

/** Everything this player can hold: found, or shown to everybody. */
export function cluesOf({ room }: PlayerRoomView): ClueView[] {
  return [...new Map([...room.yourClues, ...room.publicClues].map(clue => [clue.id, clue])).values()];
}

/** Found by this player and not laid on the table yet. */
export function isSecret({ room }: PlayerRoomView, clueId: string): boolean {
  return !room.publicClues.some(({ id }) => id === clueId);
}

/** What a clue looks like. A message has only its words, but what it tells of lies on the table. */
export function pictureOf({ room }: PlayerRoomView, { id, picture }: Clue): ImageAsset | undefined {
  return picture ?? room.publicClues.find(clue => clue.id === id)?.picture;
}

export const secretsOf = (view: PlayerRoomView): ClueView[] => cluesOf(view).filter(({ id }) => isSecret(view, id));
