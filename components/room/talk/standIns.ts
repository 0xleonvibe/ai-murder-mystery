'use client';

import { useCast } from '@/lib/client/classic/cast';
import { useRoom } from '@/lib/client/classic/store';
import type { StandIns } from '@/types/game';

const WORDS: Record<StandIns, string | undefined> = {
  talk: undefined,
  lines: '补位的人只说剧本里写好的话，不一定答得上你问的。',
  vote: '补位的人这一局只介绍自己和投票，不回话。',
};

/** What not to expect of those nobody plays. undefined: nothing, or somebody plays every character. */
export function useStandInNote(): string | undefined {
  const { room } = useRoom();
  // Before the start every empty seat is going to be one of theirs.
  const areThere = useCast().some(({ isStandIn }) => isStandIn);
  return areThere ? WORDS[room.standIns] : undefined;
}
