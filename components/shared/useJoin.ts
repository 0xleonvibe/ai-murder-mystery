'use client';

import { joinRoom } from '@/lib/client/api';

import { useSignature } from './signature';
import { useRequest } from './useRequest';

/** Taking a seat in a room: `field` is the line to sign on, `problem` what keeps the player out. */
export function useJoin(roomId: string) {
  const { field, sign } = useSignature();
  const { busy, problem, send } = useRequest();
  return { field, busy, problem, join: () => send(() => joinRoom(roomId, sign())) };
}
