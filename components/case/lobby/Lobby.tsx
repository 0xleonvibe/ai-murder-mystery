'use client';

import { useState } from 'react';

import { BrassButton, InkButton, Lamp, ScrollFade } from '@/components/kit';
import { SettingsLayer } from '@/components/shared/settings';
import { act, useConnection, usePending } from '@/lib/client/case-store';
import { present } from '@/lib/client/moments';
import { useNav } from '@/lib/client/nav';
import { hostOf } from '@/lib/client/view';

import { Heading } from '../home/Introduction';
import { Waiting } from '../home/Waiting';
import { WaitForLead } from '../shell/WaitForLead';
import { useView } from '../useView';
import { Desk } from './Desk';
import { Invitation } from './Invitation';
import { Register } from './Register';

/** Stage 'briefing': who takes part, how the others get in, and the button that opens the file. */
export function Lobby() {
  const { code, detectives, assets, case: { theme, title, subtitle, era, place } } = useView();
  const { openLayer } = useNav();
  const [openedAt] = useState(() => Date.now());
  const cutOff = useConnection() === 'reconnecting';
  const begins = usePending({ type: 'begin' });
  const host = hostOf(detectives);

  const begin = async () => present(await act({ type: 'begin' }));

  return (
    <Desk
      theme={theme}
      title={title}
      art={assets?.keyart}
      text={<><Heading era={era} place={place} title={title} subtitle={subtitle} className="lobby-head" /><Invitation code={code} title={title} /></>}
      form={(
        <>
          <ScrollFade className="application"><Register detectives={detectives} openedAt={openedAt} /></ScrollFade>
          <div className="application-actions">
            {host?.isSelf ? <InkButton label="翻开卷宗" onPress={() => void begin()} /> : (
              <p role="status" className="lobby-wait">
                <Lamp busy size={56} />
                <span><WaitForLead text={name => `等${name}翻开卷宗`} /></span>
              </p>
            )}
            {(cutOff || begins) && <Waiting className="absolute bottom-full left-0 mb-2">{cutOff ? '断线，正在重连' : '正在翻开卷宗'}</Waiting>}
          </div>
        </>
      )}
    >
      <BrassButton icon="settings" aria-label="设置" onPress={() => openLayer('settings')} className="lobby-settings" />
      <SettingsLayer />
    </Desk>
  );
}
