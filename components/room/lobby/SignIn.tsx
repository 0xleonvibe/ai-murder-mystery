'use client';

import { useState } from 'react';

import { TextButton } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { kick, useRoom } from '@/lib/client/classic/store';
import { numeral } from '@/lib/numerals';
import type { PublicPlayer } from '@/types/game';

import { useStandInNote } from '../talk/stand-ins';

/** 签到簿: everybody who has sat down, and the lines that are still empty. */
export function SignIn() {
  const { room, scenario, you } = useRoom();
  const isHost = you.publicId === room.hostPublicId;
  const seats = scenario.characters.length;
  const note = useStandInNote();
  return (
    <section aria-label="在座的人" className="classic-sign-in">
      <h2 className="printed">签到 · {room.players.length} / {seats}</h2>
      <ol>
        {Array.from({ length: seats }, (_, i) => {
          const player = room.players[i];
          return (
            <li key={player?.publicId ?? i} className="classic-sign-in-line">
              <span className="printed">{numeral(i + 1)}</span>
              {player ? <Signed player={player} mayLeave={isHost && !player.isSelf} /> : <span className="text-ink-soft">空着，开局时有人补</span>}
            </li>
          );
        })}
      </ol>
      {room.players.length < seats && note && <p className="classic-sign-in-hint"><Phrases text={note} /></p>}
    </section>
  );
}

function Signed({ player, mayLeave }: { player: PublicPlayer; mayLeave: boolean }) {
  const { publicId, name, isHost, isSelf, connected } = player;
  const [sure, setSure] = useState(false);
  const notes = [isHost && '房主', isSelf && '你', !connected && '不在'].filter(Boolean).join('，');
  if (sure) {
    return (
      <>
        <span className="classic-sign-in-name">请{name}离开？</span>
        <span className="classic-sign-in-note"><TextButton className="classic-sign-in-key" label="算了" onPress={() => setSure(false)} /><TextButton className="classic-sign-in-key" label="请离" onPress={() => { setSure(false); void kick(publicId); }} /></span>
      </>
    );
  }
  return (
    <>
      <span className="classic-sign-in-name">{name}</span>
      <span className="classic-sign-in-note">{notes}{mayLeave && <TextButton className="classic-sign-in-key" label="请离" onPress={() => setSure(true)} />}</span>
    </>
  );
}
