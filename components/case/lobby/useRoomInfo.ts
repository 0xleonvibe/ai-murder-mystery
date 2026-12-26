'use client';

import { useEffect, useEffectEvent, useState } from 'react';

import { findRoom, type RoomInfo } from '@/lib/client/api';

import { isFull } from './arrival';

/** While there is no seat. Somebody inside may get up at any moment. */
const ASK_AGAIN_MS = 10_000;

/** What the room tells somebody outside, once more after every refusal (`problem`). null as long as it has not answered. */
export function useRoomInfo(code: string, problem: string | null): RoomInfo | null {
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const isWaiting = room !== null && isFull(room);
  const ask = useEffectEvent(() => {
    void findRoom(code).then(reply => { if (reply.ok) setRoom(reply.data); });
  });

  useEffect(() => ask(), [code, problem]);

  useEffect(() => {
    if (!isWaiting) return;
    const askIfSeen = () => { if (!document.hidden) ask(); };
    const timer = setInterval(askIfSeen, ASK_AGAIN_MS);
    document.addEventListener('visibilitychange', askIfSeen);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', askIfSeen);
    };
  }, [isWaiting]);
  return room;
}
