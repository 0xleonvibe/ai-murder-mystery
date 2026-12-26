// What an NPC of a classic game keeps in mind: what was said to it, whom it suspects, and how it feels. It goes by what
// everybody at the table can hear and read. None of it gets out, except for the reason of its vote at the end.

import type { Character, CharacterMemory, Clue, ConversationSummary, SuspicionRecord } from '@/types/game';

import { readClueText } from '../clues.ts';

const CALM = '警惕';
const GUARDED = '戒备';
const CORNERED = '慌乱';
/** An NPC that is left alone calms down again, step by step. */
const CALMER: Record<string, string> = { [CORNERED]: GUARDED, [GUARDED]: CALM };

/** Out of ten. Everybody starts there, whether they have met before or not. */
const FIRST_SUSPICION = 3;

export function initializeMemory({ id }: Pick<Character, 'id'>): CharacterMemory {
  return { characterId: id, conversations: [], suspicions: [], emotionalState: CALM };
}

/** For what is said at the table. A private word in here would come up in front of the others. */
export function appendConversation(memory: CharacterMemory, ...said: ConversationSummary[]): CharacterMemory {
  return { ...memory, conversations: [...memory.conversations, ...said] };
}

// ───────────────────────── suspicion ─────────────────────────

type Suspect = Pick<Character, 'id' | 'name'>;

const suspicionOf = (memory: CharacterMemory, characterId: string): SuspicionRecord =>
  memory.suspicions.find(record => record.characterId === characterId) ?? { characterId, level: FIRST_SUSPICION, reasons: [] };

export function updateSuspicion(memory: CharacterMemory, characterId: string, delta: number, reason: string): CharacterMemory {
  const known = suspicionOf(memory, characterId);
  const level = Math.max(0, Math.min(10, known.level + delta));
  const others = memory.suspicions.filter(record => record.characterId !== characterId);
  return { ...memory, suspicions: [...others, { characterId, level, reasons: [...new Set([...known.reasons, reason])] }] };
}

/** Whoever is named in a clue on the table has something to explain. The `significance` of a clue would give them away. */
export function weighClues(memory: CharacterMemory, clues: Clue[], cast: Suspect[]): CharacterMemory {
  const named = clues.flatMap(({ content }) =>
    cast.filter(({ id, name }) => id !== memory.characterId && content.includes(name)).map(({ id }) => ({ id, clue: readClueText(content).name })));
  return named.reduce((next, { id, clue }) => updateSuspicion(next, id, 1, `和${clue ? `「${clue}」` : '一条线索'}有牵扯`), memory);
}

interface Accusation {
  accused: string[];
  /** The character of the player, never the id of the player, which is the key to the seat. */
  by?: Suspect;
}

/** A player has spoken. Whoever is accused gets nervous and suspects the accuser in turn. The others follow, a little. */
export function hearAccusation(memory: CharacterMemory, { accused, by }: Accusation): CharacterMemory {
  const accuser = by?.name ?? '有人';
  if (accused.includes(memory.characterId)) {
    return { ...(by ? updateSuspicion(memory, by.id, 2, `${accuser}把矛头指向了我`) : memory), emotionalState: CORNERED };
  }
  const calmer = { ...memory, emotionalState: CALMER[memory.emotionalState] ?? CALM };
  return accused.filter(id => id !== by?.id).reduce((next, id) => updateSuspicion(next, id, 1, `${accuser}当众指认过`), calmer);
}

const REASONS_GIVEN = 2;

/** Whom the NPC suspects most, and why. Among equals, the first of the `suspects`. */
export function primeSuspect<T extends Suspect>(memory: CharacterMemory, suspects: T[]): { suspect: T; reason?: string } {
  const level = ({ id }: Suspect): number => suspicionOf(memory, id).level;
  const suspect = suspects.reduce((first, next) => (level(next) > level(first) ? next : first));
  const reasons = suspicionOf(memory, suspect.id).reasons.slice(-REASONS_GIVEN);
  return { suspect, reason: reasons.length ? `我最怀疑${suspect.name}：${reasons.join('，')}。` : undefined };
}
