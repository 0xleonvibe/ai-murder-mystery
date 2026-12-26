'use client';

import { useEffect, useState } from 'react';

import { serverNow } from '@/lib/client/api';
import { useCast } from '@/lib/client/classic/cast';
import { useLive, useRoom, useSpeaking } from '@/lib/client/classic/store';
import type { PublicMessage } from '@/types/game';

/** So long after the last word the table has gone quiet. */
const QUIET_MS = 25_000;

const isSpoken = ({ role }: PublicMessage): boolean => role === 'npc' || role === 'player';

/** Nobody speaks, and nobody has for a while. What is read out or laid on the table does not count. */
export function useQuiet(): boolean {
  const said = useSaid();
  const isBusy = useSpeaking().length > 0;
  const hasPassed = usePassed(Math.max(0, ...said.map(({ timestamp }) => timestamp)) + QUIET_MS);
  return !isBusy && (!said.length || hasPassed);
}

/** While everybody introduces themselves: those nobody plays have done so, or will not any more, and this player has not. */
export function useIsYourTurn(): boolean {
  const { room, you } = useRoom();
  const said = useSaid();
  const people = useCast();
  const isQuiet = useQuiet();
  if (room.currentPhase !== 'INTRO' || said.some(({ authorPublicId }) => authorPublicId === you.publicId)) return false;
  const others = people.filter(({ isStandIn }) => isStandIn);
  return others.every(({ id }) => said.some(({ characterId }) => characterId === id)) || (said.length > 0 && isQuiet);
}

function useSaid(): PublicMessage[] {
  const { groupChatHistory } = useRoom().room;
  return [...groupChatHistory, ...useLive()].filter(isSpoken);
}

/** True once the clock of the server has reached `moment`. */
export function usePassed(moment: number): boolean {
  const [passed, setPassed] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setPassed(moment), Math.max(0, moment - serverNow()));
    return () => clearTimeout(timer);
  }, [moment]);
  return passed === moment;
}
