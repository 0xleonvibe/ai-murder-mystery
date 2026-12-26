'use client';

import { useMemo } from 'react';

import { Phrases } from '@/components/shared/Phrases';
import { useCast } from '@/lib/client/classic/cast';
import { merge, readMessage } from '@/lib/client/classic/messages';
import { useSections } from '@/lib/client/classic/nav';
import { canTalk } from '@/lib/client/classic/phases';
import { useReadMessages } from '@/lib/client/classic/seen';
import { TABLE, useLive, useOutgoing, useRoom, useSpeaking, useUnanswered } from '@/lib/client/classic/store';
import { phaseName } from '@/lib/phases';

import { Cast } from '../cast/Cast';
import { Picture } from '../shell/Picture';
import { useIsYourTurn } from './quiet';
import { useStandInNote } from './stand-ins';
import { TableControls } from './TableControls';
import { TalkSheet } from './TalkSheet';
import { Transcript } from './Transcript';

/** 圆桌: everybody hears what is said here. Whoever speaks stands in the light. */
export function Table() {
  const view = useRoom();
  const { room, you, reveal } = view;
  const { openPerson, openScript, openLayer, go } = useSections();
  const people = useCast();
  const live = useLive();
  const speaking = useSpeaking();
  const outgoing = useOutgoing().filter(({ to }) => to === TABLE);
  const isUnanswered = useUnanswered();
  const isYourTurn = useIsYourTurn();
  const note = useStandInNote();
  const isOpen = canTalk(room.currentPhase);
  const isMute = room.standIns === 'vote';

  const messages = useMemo(() => merge(room.groupChatHistory, live), [room.groupChatHistory, live]);
  const entries = useMemo(() => messages.map(message => readMessage(message, view)), [messages, view]);
  useReadMessages(TABLE, messages);

  const approach = (id: string) => {
    if (reveal) openScript(id);
    else if (id === you.assignedCharacterId) go('script');
    else openPerson(id);
  };
  const last = entries[entries.length - 1];
  const lit = speaking.length ? speaking.map(({ characterId }) => characterId) : last?.kind === 'speech' ? [last.characterId] : undefined;

  return (
    <>
      <Picture>
        <Cast label="在座的人" people={people} lit={lit} action={({ isYou }) => (reveal ? '看剧本：' : isYou ? '翻开自己的剧本，' : '私下问')} onPick={approach} />
      </Picture>
      <TalkSheet label="圆桌" form="圆桌笔录" title={isOpen ? phaseName(room.currentPhase, room.phaseSequence) : '桌上说过的话'} footer={<TableControls />}>
        {isOpen && !isMute && note && <p className="classic-transcript-note"><Phrases text={note} /></p>}
        {!entries.length && !outgoing.length && !speaking.length && <p className="classic-talk-empty">还没有人开口。</p>}
        <Transcript entries={entries} speaking={speaking} outgoing={outgoing} people={people} onClue={clue => openLayer(`clue:${clue.id}`)} />
        {isOpen && isMute && note && <p className="classic-transcript-note"><Phrases text={note} /></p>}
        {isUnanswered && <p role="status" className="classic-transcript-note">大家都在想，稍等再问。</p>}
        {isYourTurn && !outgoing.length && <p role="status" className="classic-transcript-turn"><b>轮到你</b><Phrases text="说说你是谁，出事的时候在哪里。" /></p>}
      </TalkSheet>
    </>
  );
}
