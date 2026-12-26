// A script that the player brings along, to be played instead of the case. Whether it holds together is for the server
// to say when the room is opened: this only takes from the file what the page tells about it.

import type { CaseCard } from '@/types/case';
import type { Scenario } from '@/types/game';

import { lengthsOf, type FlowId } from '../../../lib/game-engine/flow.ts';

export interface OwnScript {
  title: string;
  suspects: CaseCard['suspects'];
  /** What it says about its length in minutes, if it does. */
  lengths?: Record<FlowId, number>;
  json: unknown;
}

const textOf = (value: unknown, otherwise: string): string => (typeof value === 'string' && value.trim() ? value : otherwise);

function lengthsIn(script: Partial<Scenario>): OwnScript['lengths'] {
  if (typeof script.estimatedDuration !== 'number') return undefined;
  const lengths = lengthsOf({ estimatedDuration: script.estimatedDuration, phaseDurations: script.phaseDurations });
  return Object.values(lengths).every(minutes => minutes > 0 && minutes < 1000) ? lengths : undefined;
}

/** The script, or what keeps it from being one. */
export function readScript(written: string): OwnScript | string {
  let json: unknown;
  try {
    json = JSON.parse(written);
  } catch {
    return '读不出来：这不是 JSON 格式的剧本。检查一下有没有漏掉头尾。';
  }
  const script = (json ?? {}) as Partial<Scenario>;
  if (!Array.isArray(script.characters) || script.characters.length === 0) return '这份文件里没有人物，不像是剧本。';
  return {
    title: textOf(script.title, '自带剧本'),
    suspects: script.characters.map((person, i) => ({ id: String(i), name: textOf(person?.name, '无名'), title: textOf(person?.occupation, '') })),
    lengths: lengthsIn(script),
    json,
  };
}
