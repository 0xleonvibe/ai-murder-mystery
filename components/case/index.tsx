'use client';

// A detective room, from the door to the end.

import { AnimatePresence } from 'motion/react';
import { useEffect, useState } from 'react';

import { Stage, Toast } from '@/components/kit';
import { takeInHand } from '@/components/shared/in-hand';
import { RoomProblem } from '@/components/shared/RoomProblem';
import { connect, disconnect, useCase, useConnection } from '@/lib/client/case-store';
import { useHush, useNotice } from '@/lib/client/feed';
import type { CaseCard } from '@/types/case';

import { JoinRoom } from './lobby';
import { News } from './shell/News';
import { Opening } from './shell/Opening';
import { Performance } from './shell/Performance';
import { Screen } from './shell/Screen';

export interface Door {
  roomId: string;
  code: string;
  card: CaseCard;
}

export function CaseRoom({ roomId, code, card }: Door) {
  const connection = useConnection();
  const view = useCase();
  const { notice, onDone } = useNotice();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    connect(roomId);
    return disconnect;
  }, [roomId]);

  useEffect(() => takeInHand(card.id), [card.id]);

  const lost = !view && connection === 'reconnecting';
  const seated = connection !== 'signed_out' && connection !== 'gone' && !lost;
  useHush(seated && !open && 'all');
  return (
    <>
      <Stage theme={card.theme}>
        {connection === 'signed_out' && <JoinRoom roomId={roomId} code={code} card={card} />}
        {connection === 'gone' && <RoomProblem kind="gone" />}
        {lost && <RoomProblem kind="offline" onRetry={() => connect(roomId)} />}
        {seated && view && open && <><Screen /><Performance /><News /></>}
        <Toast notice={notice} onDone={onDone} />
      </Stage>
      <AnimatePresence>
        {seated && !open && <Opening key="opening" theme={card.theme} view={view} onReady={() => setOpen(true)} />}
      </AnimatePresence>
    </>
  );
}
