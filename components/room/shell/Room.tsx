'use client';

import { useEffect, useEffectEvent, useState } from 'react';

import { takeInHand } from '@/components/shared/in-hand';
import { useSections } from '@/lib/client/classic/nav';
import { useRoom } from '@/lib/client/classic/store';
import { loadFont } from '@/lib/client/fonts';
import { useWakeLock } from '@/lib/client/use-wake-lock';
import type { GamePhase } from '@/types/game';

import { Lobby } from '../lobby/Lobby';
import { Game } from './Game';
import { PhaseCard } from './PhaseCard';
import { useSoundtrack } from './use-soundtrack';

/** Whoever has a seat sees the table before the game, or the game. A new phase is announced on top of either. */
export function Room() {
  const view = useRoom();
  const { status, currentPhase } = view.room;
  const { goHome } = useSections();
  const [phase, setPhase] = useState(currentPhase);
  const [announced, setAnnounced] = useState<GamePhase>();
  if (phase !== currentPhase) {
    setPhase(currentPhase);
    setAnnounced(currentPhase);
  }

  // It begins where it takes place, whatever was open.
  const toItsPlace = useEffectEvent(goHome);
  useEffect(() => { if (announced) toItsPlace(); }, [announced]);
  useEffect(() => takeInHand(view.scenario.id), [view.scenario.id]);
  useEffect(() => void loadFont(JSON.stringify(view)), [view]);
  useWakeLock(status === 'in_progress');
  useSoundtrack();

  return (
    <>
      {status === 'lobby' ? <Lobby /> : <Game />}
      {/* The end has a performance of its own. */}
      {announced && announced !== 'REVEAL' && <PhaseCard key={announced} phase={announced} onDone={() => setAnnounced(undefined)} />}
    </>
  );
}
