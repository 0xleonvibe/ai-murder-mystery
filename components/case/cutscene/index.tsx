'use client';

import { useEffect, useState, type ReactNode } from 'react';

import { CinemaFrame, InkButton, Lamp } from '@/components/kit';
import { act, usePending } from '@/lib/client/case-store';
import { present, useHold, usePlaying } from '@/lib/client/moments';
import { hostOf } from '@/lib/client/view';

import { WaitForLead } from '../shell/WaitForLead';
import { useView } from '../useView';
import './cutscene.css';
import { useBeats } from './useBeats';

/** Stages 'prologue' and 'interlude': plays `view.cutscene`. When it is over, the host takes everybody on. */
export function Cutscene() {
  const { stage, cutscene, detectives } = useView();
  const beats = useBeats(cutscene);
  const [over, setOver] = useState(!beats.length);
  useHold(!over);

  // The title comes when the change of stage has gone dark, and stays when the next one begins.
  const playing = usePlaying();
  const [begun, setBegun] = useState(false);
  if (!playing && !begun) setBegun(true);
  useFirstKey();

  const host = hostOf(detectives);
  const goOn = async () => present(await act({ type: 'advance', from: stage }));
  const finish = () => {
    setOver(true);
    if (host?.isSelf) void goOn();
  };

  return (
    <div className="cutscene">
      {begun && !over && <CinemaFrame title={cutscene?.title} beats={beats} onDone={finish} />}
      {over && (host?.isSelf ? <GoOn onPress={() => void goOn()} /> : <Wait><WaitForLead text={name => `等${name}带队往下走`} /></Wait>)}
    </div>
  );
}

/** On a page that has just been loaded nothing has the focus, so the first key would be lost. */
function useFirstKey(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.activeElement !== document.body || (event.key !== 'Enter' && event.key !== ' ')) return;
      const next = document.querySelector<HTMLElement>('.cinema [data-next]');
      if (!next) return;
      event.preventDefault(); // or the button gets the rest of the same key press
      next.focus();
      next.click();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** Only seen when the way on takes long, or did not work. */
function GoOn({ onPress }: { onPress: () => void }) {
  const pending = usePending();
  if (pending) return <Wait>正在往下走</Wait>;
  return <InkButton label="继续" onPress={onPress} className="cutscene-on" />;
}

function Wait({ children }: { children: ReactNode }) {
  return <div role="status" className="cutscene-wait"><Lamp scenic busy level={2} size={150} /><p>{children}</p></div>;
}
