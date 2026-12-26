'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { LockWheels, useStage } from '@/components/kit';
import { useRequest } from '@/components/shared/useRequest';
import { findRoom } from '@/lib/client/api';
import { CODE_LENGTH } from '@/lib/limits';
import { numeral } from '@/lib/numerals';

import { Waiting } from './Waiting';

/** 房间码: the way into a room somebody else has opened. */
export function RoomLock() {
  const { remark } = useStage();
  const router = useRouter();
  const [code, setCode] = useState('');
  const { busy, send } = useRequest();
  const place = useRef<HTMLDivElement>(null);
  const say = (text: string) => { if (place.current) remark(text, place.current.lastElementChild!); };

  const enter = async (wanted: string) => {
    const room = await send(() => findRoom(wanted));
    if (room?.ok) router.push(`/room/${room.data.code}`);
    else if (room) say(room.error.code === 'not_found' ? '没有这个房间。对一对房间码。' : room.error.message);
  };

  return (
    // The lock itself only clicks when it is not set.
    <div ref={place} className="home-lock" onSubmitCapture={() => { if (code.length < CODE_LENGTH) say(`房间码一共${numeral(CODE_LENGTH)}位。`); }}>
      {busy && <Waiting className="absolute bottom-full left-3 mb-3">正在找房间</Waiting>}
      <LockWheels value={code} onChange={setCode} busy={busy} onSubmit={wanted => void enter(wanted)} />
    </div>
  );
}
