'use client';

import { useState } from 'react';

import { TextButton } from '@/components/kit';
import { serverNow } from '@/lib/client/api';
import { countOf } from '@/lib/numerals';
import type { SeatedGame } from '@/types/case';

import { ago, progressOf, wayInto } from './played';
import './PlayedGames.css';
import { useWayInto } from './useWayInto';
import { Waiting } from './Waiting';
import { TICKETS } from './words';

/** What does not fit into so many lines is folded up. */
const LINES = 3;

/** What has been played of the case on this device: every line leads back into its game. */
export function PlayedGames({ games }: { games: SeatedGame[] }) {
  const [now] = useState(serverNow);
  const [unfolded, setUnfolded] = useState(false);
  const { leaving, enter } = useWayInto();
  const shown = unfolded || games.length <= LINES ? games : games.slice(0, LINES - 1);
  const folded = games.length - shown.length;
  return (
    <ul aria-label="玩过的局" className="played">
      {shown.map(game => (
        <li key={game.roomId}>
          <b>{TICKETS[game.mode].label} · {progressOf(game)}</b>
          <span>{ago(now - game.updatedAt)}</span>
          <TextButton label={wayInto(game)} onPress={() => enter(game)} className="played-way" />
        </li>
      ))}
      {folded > 0 && <li><TextButton label={`还有${countOf(folded)}局`} onPress={() => setUnfolded(true)} /></li>}
      {leaving && <li className="contents"><Waiting className="absolute right-0 bottom-full">正在取卷宗</Waiting></li>}
    </ul>
  );
}
