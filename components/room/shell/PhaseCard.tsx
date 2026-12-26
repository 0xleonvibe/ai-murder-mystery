'use client';

import { CinemaFrame, type CinemaBeat } from '@/components/kit';
import { useCast } from '@/lib/client/classic/cast';
import { readMessage } from '@/lib/client/classic/messages';
import { useRoom } from '@/lib/client/classic/store';
import { PHASE_NARRATIONS } from '@/lib/game-engine/phase-manager';
import { phaseName } from '@/lib/phases';
import type { GamePhase } from '@/types/game';

/** 幕名: what comes now, in the words of whoever runs the game. The first one also says who this player is. */
export function PhaseCard({ phase, onDone }: { phase: GamePhase; onDone: () => void }) {
  const view = useRoom();
  const { room, scenario } = view;
  const role = useCast().find(({ isYou }) => isYou);
  const picture = scenario.setting.picture ?? null;

  const announcement = room.groupChatHistory.map(message => readMessage(message, view)).findLast(({ kind }) => kind === 'narration');
  const text = announcement?.kind === 'narration' ? announcement.text : PHASE_NARRATIONS[phase];
  const beats = sentences(text).map((sentence): CinemaBeat => ({ text: sentence, picture }));
  if (phase === 'READING' && role) beats.push({ text: `你抽到的是${role.name}，${role.title}。`, picture, figure: { sprites: role.portrait && { neutral: role.portrait } } });
  return <CinemaFrame title={phaseName(phase, room.phaseSequence)} beats={beats} onDone={onDone} />;
}

/** As many characters as fit below the picture on the smallest screen. */
const LONGEST = 42;

/** One at a time, short ones together. */
function sentences(text: string): string[] {
  const beats: string[] = [];
  for (const sentence of text.match(/[^。！？\n]+(?:[。！？]+[」』”’）]*)?/g) ?? []) {
    const last = beats[beats.length - 1];
    if (last && last.length + sentence.length <= LONGEST) beats[beats.length - 1] = last + sentence.trim();
    else beats.push(sentence.trim());
  }
  return beats.filter(Boolean);
}
