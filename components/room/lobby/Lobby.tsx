'use client';

import { useState } from 'react';

import { InkButton, Sheet, SheetHead } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { SettingsLayer } from '@/components/shared/settings';
import { useCast } from '@/lib/client/classic/cast';
import { useSections } from '@/lib/client/classic/nav';
import { start, useBusy, useRoom } from '@/lib/client/classic/store';

import { Cast } from '../cast/Cast';
import { Backdrop } from '../shell/Backdrop';
import { Prose } from '../shell/Prose';
import { RoomPlate } from '../shell/RoomPlate';
import { useWait } from '../shell/use-wait';
import { InviteKey, InviteLayer } from './Invite';
import { SignIn } from './SignIn';
import './lobby.css';

/** Before the game: who sits at the table, how to call the others, and the button that hands out the scripts. */
export function Lobby() {
  const { room, scenario, you } = useRoom();
  const { layers, openLayer, closeLayer } = useSections();
  const people = useCast();
  const [seen, setSeen] = useState<string>();
  const isHost = you.publicId === room.hostPublicId;
  const wait = useWait('发剧本');
  const starting = useBusy('start');
  const person = people.find(({ id }) => id === seen);
  const { era, location, picture } = scenario.setting;

  return (
    <main className="classic-screen">
      <Backdrop asset={picture} dim={0.42} />
      <Cast label="这一局的角色" people={people} lit={seen ? [seen] : undefined} onPick={id => setSeen(id === seen ? undefined : id)} className="classic-lobby-cast" />
      <Sheet
        label={scenario.title}
        className="classic-lobby-sheet"
        footer={
          <div className="px-3 pb-3 pt-1">
            {isHost
              ? <InkButton label={starting ? '正在抽角色' : '发剧本'} note="角色随机抽，空位有人补" onPress={() => void start()} />
              : <p className="classic-lobby-wait"><Phrases text={wait} /></p>}
          </div>
        }
      >
        <p className="printed">{[era, location].filter(Boolean).join(' · ')}</p>
        <SheetHead title={scenario.title} />
        {person && <Prose key={person.id} className="classic-lobby-person" lead={<b>{person.name}</b>} text={`${person.title}，${person.age} 岁。${person.intro}`} />}
        <SignIn />
        <Prose className="mt-4" text={scenario.description} />
      </Sheet>
      <RoomPlate onSettings={() => openLayer('settings')}><InviteKey code={room.code} onPress={() => openLayer('invite')} /></RoomPlate>
      <InviteLayer open={layers.includes('invite')} onClose={() => closeLayer('invite')} code={room.code} title={scenario.title} />
      <SettingsLayer classic={room.code} />
    </main>
  );
}
