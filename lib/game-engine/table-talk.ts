// What is said in a classic room, and what the NPCs make of it. Pure, so that routes can run it inside changeRoom.

import type { ChatMessage, GamePhase, Room, Scenario } from '@/types/game';

import { accusedIn } from './accusation.ts';
import { appendConversation, hearAccusation } from './memory-manager.ts';
import { requirePhase } from './phase-gate.ts';

/** What the NPCs react to. */
export interface Remark {
  /** Once it is over, nobody comes back to it. */
  phase: GamePhase;
  /** Empty, if nobody has asked for anything in particular: the NPCs are given the floor, or a clue. */
  words: string;
  /** Who has spoken. The NPCs know the others by their characters, not by what the players call themselves. */
  characterId?: string;
  /** What a player has laid on the table. */
  clueId?: string;
}

export const nameOf = ({ characters }: Scenario, characterId?: string): string => characters.find(({ id }) => id === characterId)?.name ?? '有人';

export const sayAloud = (room: Room, ...lines: ChatMessage[]): Room => ({ ...room, groupChatHistory: [...room.groupChatHistory, ...lines] });

/** A player says something to everybody, and the NPCs take note of whom it accuses. Said twice, a line only counts once. */
export function speakUp(room: Room, { characters }: Scenario, line: ChatMessage): Room {
  if (room.groupChatHistory.some(({ id }) => id === line.id)) return room;
  const heard = { accused: accusedIn(line.content, characters), by: characters.find(({ id }) => id === line.characterId) };
  const characterMemories = Object.fromEntries(Object.entries(room.characterMemories).map(([id, memory]) => [id, hearAccusation(memory, heard)]));
  return sayAloud({ ...room, characterMemories }, line);
}

/** An NPC answers in front of everybody, and remembers what it was about. */
export function answerAloud(room: Room, scenario: Scenario, characterId: string, reply: ChatMessage, { words, characterId: from }: Remark): Room {
  const question = words ? [{ speaker: nameOf(scenario, from), byPlayer: true, summary: words }] : [];
  const memory = appendConversation(room.characterMemories[characterId], ...question, { speaker: nameOf(scenario, characterId), summary: reply.content });
  return sayAloud({ ...room, characterMemories: { ...room.characterMemories, [characterId]: memory } }, reply);
}

// ───────────────────────── in private ─────────────────────────

/** Where a player keeps the talk with a character. */
export const threadKey = (playerId: string, characterId: string): string => `${playerId}:${characterId}`;

/** One player writes to another. Sent twice, a line is only kept once. */
export function writeInPrivate(room: Room, line: ChatMessage): Room {
  requirePhase(room, 'allowsChat');
  const thread = threadKey(line.playerId!, line.characterId!);
  return room.privateChats[thread]?.some(({ id }) => id === line.id) ? room : sayInPrivate(room, thread, line);
}

/** The only place that keeps a private word. In the memory of an NPC it would come up in front of the others. */
export const sayInPrivate = (room: Room, thread: string, ...lines: ChatMessage[]): Room => ({
  ...room, privateChats: { ...room.privateChats, [thread]: [...(room.privateChats[thread] ?? []), ...lines] },
});

/** As if the question had never been asked. */
export const takeBack = (room: Room, thread: string, messageId: string): Room => ({
  ...room, privateChats: { ...room.privateChats, [thread]: room.privateChats[thread].filter(({ id }) => id !== messageId) },
});
