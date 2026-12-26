'use client';

import { useRouter } from 'next/navigation';

import { useRequest } from '@/components/shared/useRequest';
import { createRoom, sendAction, type NewRoom } from '@/lib/client/api';
import { randomId } from '@/lib/client/random-id';

/**
 * Opens a room and goes there. `begin` leaves out the register: whoever plays alone sees the prologue next. If only
 * that second step fails, the register comes up after all, and its button does the same. `clear` takes back what was said
 * about the last try.
 */
export function useNewRoom() {
  const router = useRouter();
  const { busy, problem, send, clear } = useRequest();

  const openRoom = async (wanted: NewRoom, { begin = false } = {}) => {
    const room = await send(() => createRoom(wanted));
    if (!room?.ok) return;
    if (begin) await sendAction(room.data.roomId, { requestId: randomId(), action: { type: 'begin' } });
    // Instead of the open book, so that the back key leads from the room to the shelf.
    router.replace(`/room/${room.data.code}`);
  };
  return { busy, problem, openRoom, clear };
}
