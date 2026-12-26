'use client';

import { useMemo } from 'react';

import { Sprite, Stub, Tied, Words } from '@/components/kit';
import { isLong, playedBy, useCast } from '@/lib/client/classic/cast';
import type { Entry } from '@/lib/client/classic/messages';
import { useSections } from '@/lib/client/classic/nav';
import { canTalk, silenceOf } from '@/lib/client/classic/phases';
import { useReadMessages } from '@/lib/client/classic/seen';
import { useOutgoing, useRoom, whisper } from '@/lib/client/classic/store';

import { Picture } from '../shell/Picture';
import { Composer } from './Composer';
import { useStandInNote } from './stand-ins';
import { TalkSheet } from './TalkSheet';
import { Transcript } from './Transcript';

/** 私谈: between two people, and nobody else ever sees it. */
export function Private({ personId }: { personId: string }) {
  const { room, you } = useRoom();
  const { go, openTab } = useSections();
  const people = useCast();
  const person = people.find(({ id }) => id === personId);
  const outgoing = useOutgoing().filter(({ to }) => to === personId);
  const note = useStandInNote();

  const messages = room.yourPrivateChats[personId] ?? NONE;
  // On the server these messages carry the character they were said to, whoever said them.
  const entries = useMemo(() => messages.map(({ id, content, authorPublicId }): Entry => {
    const mine = authorPublicId === you.publicId;
    return { kind: 'speech', id, characterId: (mine ? you.assignedCharacterId : personId) ?? '', text: content, mine };
  }), [messages, you, personId]);
  useReadMessages(personId, messages);
  if (!person) return null;

  const answering = room.awaiting === person.id ? [{ id: 'answer', characterId: person.id, text: '' }] : [];
  const isMute = person.isStandIn && room.standIns === 'vote';
  return (
    <>
      <Picture><Sprite sprites={person.portrait && { neutral: person.portrait }} align="aside" speaking={answering.length > 0} /></Picture>
      <TalkSheet
        label={`和${person.name}私谈`}
        form={`私谈 · ${playedBy(person)}`}
        title={<><b className="woodtype text-head">{person.name}</b><small><Words text={person.title} /></small></>}
        footer={
          <Composer
            to={person.id}
            label={`私下对${person.name}说`}
            placeholder={isLong(person.name) ? '只说给这个人听' : `只说给${person.name}听`}
            onSend={text => void whisper(person.id, text)}
            // One question at a time. Somebody at another screen may take a while, and is not waited for.
            busy={outgoing.length > 0 || (person.isStandIn && room.awaiting !== undefined)}
            closed={!canTalk(room.currentPhase) ? silenceOf(room.currentPhase) : isMute ? note : undefined}
          >
            <Stub label="换个人" onPress={() => go('private')} />
            <Stub label="看档案" onPress={() => openTab('people', person.id)} />
          </Composer>
        }
      >
        {!entries.length && !outgoing.length && !isMute && <p className="classic-talk-empty"><Tied text={`只有你们两个人。${person.isStandIn ? note ?? `问问${person.name}不肯当众说的事。` : `${person.name}会在自己的屏幕上看到。`}`} /></p>}
        <Transcript entries={entries} outgoing={outgoing} speaking={answering} people={people} />
      </TalkSheet>
    </>
  );
}

const NONE: never[] = [];
