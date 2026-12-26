'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { playAgain } from '@/lib/client/api';
import { notify } from '@/lib/client/feed';
import { shortened } from '@/lib/client/news';

import { useRequest } from './useRequest';

/**
 * 「再来一局」, for everybody who has reached the end: whoever presses first opens the room, and the others read who it was
 * and follow. Spread it into a <Stub>. `by` is `nextGameBy` of the view.
 */
export function useNextGame(roomId: string, by?: string) {
  const router = useRouter();
  const { send } = useRequest();
  /** Whose game nobody can join any more. */
  const [closed, setClosed] = useState<string>();
  const leader = by === closed ? undefined : by;

  const play = async () => {
    const reply = await send(() => playAgain(roomId, leader !== undefined));
    if (reply?.ok) router.push(`/room/${reply.data.code}`);
    else if (reply) {
      notify(reply.error.message);
      if (reply.error.code === 'not_available') setClosed(leader);
    }
  };
  return { label: leader ? `跟${shortened(leader)}再来一局` : '再来一局', onPress: () => void play() };
}
