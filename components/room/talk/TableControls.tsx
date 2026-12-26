'use client';

import { useState } from 'react';

import { Stub } from '@/components/kit';
import { serverNow } from '@/lib/client/api';
import { isLong, useCast } from '@/lib/client/classic/cast';
import { secretsOf } from '@/lib/client/classic/clues';
import { useSections } from '@/lib/client/classic/nav';
import { canTalk, silenceOf } from '@/lib/client/classic/phases';
import { TABLE, invite, say, useBusy, useOutgoing, useRoom, useSpeaking } from '@/lib/client/classic/store';

import { NextPhaseStub } from '../shell/NextPhase';
import { Composer } from './Composer';
import { usePassed, useQuiet } from './quiet';

/** What can be done at the table: speak, show a clue, ask the quiet ones, and for the host, go on. */
export function TableControls() {
  const view = useRoom();
  const { room } = view;
  const { openLayer } = useSections();
  const people = useCast();
  const you = people.find(person => person.isYou);
  const busy = useOutgoing().some(({ to }) => to === TABLE);
  const open = canTalk(room.currentPhase);
  const canAnswer = room.standIns !== 'vote' && people.some(({ isStandIn }) => isStandIn);

  return (
    <Composer
      to={TABLE}
      label="对大家说"
      placeholder={you && !isLong(you.name) ? `以${you.name}的身份说` : '对大家说'}
      onSend={text => void say(text)}
      busy={busy}
      closed={open ? undefined : silenceOf(room.currentPhase)}
    >
      {open && <Stub label="出示线索" disabledReason={secretsOf(view).length ? undefined : '你手里没有能出示的线索'} onPress={() => openLayer('present')} />}
      {open && canAnswer && <InviteStub />}
      <NextPhaseStub />
    </Composer>
  );
}

const AGAIN_MS = 8_000;

/** Those nobody plays would like to be asked. In company only when the table has gone quiet, or they would talk all the time. */
function InviteStub() {
  const isAlone = useRoom().room.connectedHumanCount <= 1;
  const isQuiet = useQuiet();
  const isSpeaking = useSpeaking().length > 0;
  const isAsking = useBusy('invite');
  const [asked, setAsked] = useState(0);
  const again = usePassed(asked + AGAIN_MS);

  const reason = isSpeaking || isAsking ? '有人正要说话' : isAlone ? undefined : !again ? '请过了，等等看' : !isQuiet ? '还没冷场，先听听大家怎么说' : undefined;
  return <Stub label="请人开口" disabledReason={reason} onPress={() => { setAsked(serverNow()); void invite(); }} />;
}
