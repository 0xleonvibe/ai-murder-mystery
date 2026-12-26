// What this device has played of a case: which games there are, and what is said about them.

import type { CaseCard, CaseStage, SeatedGame } from '@/types/case';
import type { RoomMode } from '@/types/game';

import { countOf } from '../../../lib/numerals.ts';
import { phaseName } from '../../../lib/phases.ts';

/** The one left last, of those that can still be played. */
export const unfinishedOf = ({ games = [] }: CaseCard): SeatedGame | undefined => games.find(game => !game.finished);

/** The truth is known from the other way to play, and this one has the same. */
export function isSpoilt({ games = [], bestRank }: CaseCard, mode: RoomMode): boolean {
  const known = new Set(games.filter(game => game.finished).map(game => game.mode));
  if (bestRank) known.add('detective'); // is remembered for longer than the game
  return known.size > 0 && !known.has(mode);
}

const STAGES: Record<CaseStage, string> = {
  briefing: '名册', prologue: '序幕', act1: '第一幕', interlude: '幕间', act2: '第二幕', accusation: '呈文', showdown: '对决', epilogue: '结局',
};

/** Where it was left, or how it went. */
export function progressOf(game: SeatedGame): string {
  if (game.mode === 'classic') return phaseName(game.phase, game.phaseSequence);
  return game.rank ? `评级 ${game.rank}` : STAGES[game.stage];
}

/** On the key that leads back into it. */
export function wayInto({ mode, finished }: SeatedGame): string {
  if (finished) return '翻看案卷';
  return mode === 'classic' ? '回到座位' : '继续调查';
}

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

/** 「两小时前」 */
export function ago(ms: number): string {
  if (ms >= DAY) return `${countOf(Math.floor(ms / DAY))}天前`;
  if (ms >= HOUR) return `${countOf(Math.floor(ms / HOUR))}小时前`;
  return ms >= MINUTE ? `${countOf(Math.floor(ms / MINUTE))}分钟前` : '刚才';
}
