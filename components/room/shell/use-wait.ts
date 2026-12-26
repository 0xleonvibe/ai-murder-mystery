'use client';

import { useRoom } from '@/lib/client/classic/store';
import { hostOf } from '@/lib/client/view';

/** Whom a player waits for who does not lead the game, and for what: 「等沈砚开场」. `before` goes in front, as long as that somebody is there. */
export function useWait(deed: string, before = ''): string {
  const { players } = useRoom().room;
  const host = hostOf(players);
  if (host?.connected) return `${before}等${host.name}${deed}`;
  // Before long the server passes the lead on to the first one at the table who is there.
  const next = players.find(({ connected, isSelf }) => connected || isSelf);
  return `${host?.name ?? '房主'}暂时不在，过一会儿就由${!next || next.isSelf ? '你' : next.name}${deed}`;
}
