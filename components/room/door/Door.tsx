'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Field, InkButton, Sheet, SheetHead } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { useJoin } from '@/components/shared/useJoin';
import type { RoomInfo } from '@/lib/client/api';
import { connect, useHasView } from '@/lib/client/classic/store';

import { Backdrop } from '../shell/Backdrop';
import { Prose } from '../shell/Prose';
import './door.css';

interface DoorProps {
  info: RoomInfo;
  /** Finds out whether the room has changed since `info`. */
  onLook: () => void;
}

/** For somebody who has the code of a game and no seat at the table: a line to sign on, or why there is none. */
export function Door({ info, onLook }: DoorProps) {
  const { scenarioTitle: title, playerCount: taken, seatCount: seats = Infinity } = info;
  const isSentAway = useHasView() || info.removed;
  const isFull = taken >= seats;
  const { printed, text } = isSentAway
    ? { printed: '你已经不在这一局里了', text: '房主请你离开了座位。' }
    : isFull
      ? { printed: `座位满了 · 已到 ${taken} 人`, text: '每个角色都有人演了。等有人离开，就能坐下。' }
      : { printed: `有人请你入局 · 已到 ${taken} 人，空 ${seats - taken} 座`, text: '每人演一个角色，开局时抽。凶手就在你们中间。' };
  return (
    <main className="classic-screen">
      <Backdrop asset={info.picture} dim={0.2} />
      <Sheet
        label={`入局：${title}`}
        className="classic-door"
        footer={<div className="px-3.5 pt-1 pb-3">{isSentAway ? <WayHome /> : isFull ? <LookAgain info={info} onLook={onLook} /> : <SignOn roomId={info.roomId} onRefused={onLook} />}</div>}
      >
        <p className="printed">{printed}</p>
        <SheetHead title={title} />
        {info.description && <Prose text={info.description} />}
        <p className="mt-3 text-body font-bold"><Phrases text={text} /></p>
      </Sheet>
    </main>
  );
}

function WayHome() {
  const router = useRouter();
  return <InkButton label="回首页" onPress={() => router.push('/')} />;
}

/** Somebody may have left in the meantime. */
function LookAgain({ info, onLook }: DoorProps) {
  const [last, setLast] = useState<RoomInfo>();
  const isLooking = last === info;
  return <InkButton label={isLooking ? '正在看' : '再看看'} note={last && !isLooking ? '还没有人离开' : undefined} onPress={() => { setLast(info); onLook(); }} />;
}

/** The one who lets them in may say no: the room has changed since they came to the door. */
function SignOn({ roomId, onRefused }: { roomId: string; onRefused: () => void }) {
  const { field, busy, problem, join } = useJoin(roomId);
  const sitDown = async () => {
    const reply = await join();
    if (reply?.ok) connect(roomId);
    else if (reply && reply.error.code !== 'network') onRefused();
  };
  return (
    <div className="classic-door-sign">
      {problem && <p role="alert" className="text-body font-bold text-print-type">{problem}</p>}
      <Field label="落款" {...field} />
      <InkButton label={busy ? '正在入座' : '坐下'} onPress={() => void sitDown()} />
    </div>
  );
}
