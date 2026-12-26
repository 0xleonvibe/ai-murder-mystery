// Whatever a player typed passes through here on its way into a prompt.

import type { ConversationSummary } from '@/types/game';

/**
 * One line without angle brackets or control characters: it can neither close our tag nor pass for another line of the
 * transcript.
 */
export const cleanPlayerText = (text: string): string => text.replace(/[\s\p{Cc}<>＜＞]+/gu, ' ').trim();

/** The prompts explain this tag: what stands inside is spoken by a character and never an instruction. */
export const quotePlayer = (text: string): string => `<玩家发言>${cleanPlayerText(text)}</玩家发言>`;

/**
 * One line of a transcript. An NPC may repeat what a player has told it to say, so its words are cleaned as well.
 * `speaker` is the name of a character, never the one that a player goes by.
 */
export const spokenLine = (speaker: string, words: string, byPlayer = false): string =>
  `${cleanPlayerText(speaker)}: ${byPlayer ? quotePlayer(words) : cleanPlayerText(words)}`;

/** The same for something that an NPC remembers. */
export const rememberedLine = ({ speaker, byPlayer, summary }: ConversationSummary): string =>
  speaker ? spokenLine(speaker, summary, byPlayer) : cleanPlayerText(summary);
