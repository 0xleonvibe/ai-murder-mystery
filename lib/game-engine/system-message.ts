import { randomUUID } from 'node:crypto';

import type { ChatMessage } from '@/types/game';

/** A line in the group chat that nobody at the table has said. */
export function systemMessage(content: string, about: Pick<ChatMessage, 'kind' | 'clueId' | 'place' | 'by' | 'playerId'> = {}): ChatMessage {
  return { id: randomUUID(), role: 'system', content, ...about, timestamp: Date.now() };
}
