// What an NPC of a classic game keeps in mind of the talk at the table. None of it gets out.

import type { Character, CharacterMemory, ConversationSummary } from '@/types/game';

export const initializeMemory = ({ id }: Pick<Character, 'id'>): CharacterMemory => ({ characterId: id, conversations: [] });

/** For what is said at the table. A private word in here would come up in front of the others. */
export function appendConversation(memory: CharacterMemory, ...said: ConversationSummary[]): CharacterMemory {
  return { ...memory, conversations: [...memory.conversations, ...said] };
}
