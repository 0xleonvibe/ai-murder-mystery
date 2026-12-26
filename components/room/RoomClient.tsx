'use client';

// A classic room, from the door to the end: finds the room behind a code, opens the connection, and shows what belongs
// to where the game stands.

import { useCallback, useEffect, useState } from 'react';

import { Stage, Toast } from '@/components/kit';
import { RoomProblem } from '@/components/shared/RoomProblem';
import { findRoom, type ApiError, type Reply, type RoomInfo } from '@/lib/client/api';
import { recall } from '@/lib/client/classic/seen';
import { connect, disconnect, useConnection, useHasView } from '@/lib/client/classic/store';
import { useNotice } from '@/lib/client/feed';

import { Door } from './door/Door';
import { Room } from './shell/Room';
import { Waiting } from './shell/Waiting';

/** Before the case is known, and for a script that does not say: the plainest of the four sets of materials. */
const PLAIN = 'tutorial';

export function RoomClient({ code }: { code: string }) {
  const { found, look, lookAgain } = useFoundRoom(code);
  const info = found?.ok ? found.data : undefined;
  const roomId = info?.roomId;

  useEffect(() => {
    if (!roomId) return;
    recall(roomId);
    connect(roomId);
    return disconnect;
  }, [roomId]);

  return (
    <Stage theme={info?.theme ?? PLAIN}>
      {found && !found.ok
        ? <Closed code={found.error.code} onRetry={lookAgain} />
        : info ? <Inside info={info} onLook={look} /> : <Waiting />}
      <Toast {...useNotice()} />
    </Stage>
  );
}

function Inside({ info, onLook }: { info: RoomInfo; onLook: () => void }) {
  const connection = useConnection();
  const hasView = useHasView();
  if (connection === 'gone' || connection === 'outdated') return <RoomProblem kind={connection} />;
  // Before the view: whoever was removed from the room still holds the last one.
  if (connection === 'signed_out') return info.status === 'lobby' ? <Door info={info} onLook={onLook} /> : <RoomProblem kind={info.status === 'finished' ? 'finished' : 'started'} />;
  if (hasView) return <Room />;
  return connection === 'reconnecting' ? <RoomProblem kind="offline" onRetry={() => connect(info.roomId)} /> : <Waiting />;
}

interface FoundRoom {
  found: Reply<RoomInfo> | null;
  /** Finds out what has changed, without a word. */
  look: () => void;
  /** Starts from nothing. */
  lookAgain: () => void;
}

function useFoundRoom(code: string): FoundRoom {
  const [found, setFound] = useState<Reply<RoomInfo> | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    void findRoom(code).then(reply => { if (current) setFound(reply); });
    return () => { current = false; };
  }, [code, attempt]);
  const look = useCallback(() => setAttempt(now => now + 1), []);
  const lookAgain = useCallback(() => {
    setFound(null);
    look();
  }, [look]);
  return { found, look, lookAgain };
}

interface ClosedProps {
  /** Of the refusal. */
  code: ApiError['code'];
  onRetry: () => void;
}

/** Nobody was led to a room. */
function Closed({ code, onRetry }: ClosedProps) {
  if (code === 'network' || code === 'internal') return <RoomProblem kind="offline" onRetry={onRetry} />;
  if (code === 'rate_limited') return <RoomProblem kind="busy" onRetry={onRetry} />;
  return <RoomProblem kind={code === 'outdated' ? 'outdated' : 'gone'} />;
}
