'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { Field, InkButton, Paper, Pin, ScrollFade } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { useJoin } from '@/components/shared/useJoin';
import { audio, themeMusic } from '@/lib/client/audio';
import { connect, useCase } from '@/lib/client/case-store';

import type { Door } from '..';
import { Introduction } from '../home/Introduction';
import { Suspects } from '../home/Suspects';
import { Waiting } from '../home/Waiting';
import { greeting, reasonToKnock, tellProgress } from './arrival';
import { Desk } from './Desk';
import { useRoomInfo } from './useRoomInfo';

/** For a visitor who has the code but no seat: what the case is about, who is inside, and a line to sign on. */
export function JoinRoom({ roomId, code, card }: Door) {
  const router = useRouter();
  const { field, busy, problem, join } = useJoin(roomId);
  const room = useRoomInfo(code, problem);
  // The last picture stays when somebody loses their seat.
  const wasInside = useCase() !== null;

  useEffect(() => audio.music(themeMusic(card.theme), 'title'), [card.theme]);

  const enter = async () => {
    const reply = await join();
    if (!reply?.ok) return;
    connect(roomId);
    tellProgress(roomId, card.theme);
  };

  return (
    <Desk
      theme={card.theme}
      title={card.title}
      art={card.keyart}
      text={<Introduction card={card} />}
      pictures={<Suspects suspects={card.suspects} />}
      form={(
        <>
          <ScrollFade className="application">
            <div className="application-form">
              <Paper cut="chit" role="status" className="door">
                <Pin className="invite-pin" />
                <b><Phrases text={reasonToKnock(room, wasInside)} /></b>
                {room && !room.removed && <span><Phrases text={greeting(room, card.theme)} /></span>}
              </Paper>
              {!room?.removed && <Field label="落款" {...field} />}
            </div>
          </ScrollFade>
          <div className="application-actions">
            {room?.removed ? <InkButton label="回首页" onPress={() => router.push('/')} /> : (
              <>
                {problem && <p role="alert" className="application-problem">{problem}</p>}
                <InkButton label="加入调查" onPress={() => void enter()} />
              </>
            )}
            {busy && <Waiting className="absolute bottom-full left-0 mb-2">正在进去</Waiting>}
          </div>
        </>
      )}
    />
  );
}
