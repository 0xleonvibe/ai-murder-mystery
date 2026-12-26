import type { Scenario, StandIns } from '@/types/game';

import { linesOf } from '../game-engine/prepared-lines.ts';
import { isLLMConfigured } from './llm-provider.ts';

/** What the characters of a scenario can do on this server when nobody plays them. */
export function standInsOf({ characters }: Scenario): StandIns {
  if (isLLMConfigured()) return 'talk';
  return characters.some(character => linesOf(character).length) ? 'lines' : 'vote';
}
