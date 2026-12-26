'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Lamp, Paper, TextButton, Tied, useStage } from '@/components/kit';
import { useSettings } from '@/lib/client/settings';

import { useView } from '../../useView';
import './Reminder.css';

/** It can be read for so long, whatever the player does in the meantime. */
const READABLE_MS = 2000;

/**
 * A remark of the assistant the first time something happens. It holds nobody up: a tap anywhere else does what it
 * always does, and sends the note away. Can be switched off right here.
 */
export function Reminder({ text, onDone }: { text: string; onDone: () => void }) {
  const { stage, case: { assistant } } = useView();
  const { overlay } = useStage();
  const set = useSettings(settings => settings.set);
  const note = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  const leave = () => setLeaving(true);

  useEffect(() => {
    const readUntil = performance.now() + READABLE_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onTap = ({ target }: MouseEvent) => {
      if (!note.current?.contains(target as Node)) timer ??= setTimeout(leave, readUntil - performance.now());
    };
    window.addEventListener('click', onTap, true);
    return () => {
      window.removeEventListener('click', onTap, true);
      clearTimeout(timer);
    };
  }, []);

  const never = () => {
    set({ tips: false });
    leave();
  };
  return overlay && createPortal(
    <div
      ref={note}
      role="status"
      className="reminder"
      data-above={stage === 'showdown' || undefined}
      data-leaving={leaving || undefined}
      onAnimationEnd={({ animationName }) => { if (animationName === 'reminder-away') onDone(); }}
    >
      <Paper cut="chit" lift="high" className="reminder-note">
        <p className="printed">{assistant.name}提醒</p>
        <p className="reminder-text"><Tied text={text} /></p>
        <div className="reminder-foot"><TextButton label="不用再提醒" onPress={never} /><TextButton label="知道了" onPress={leave} /></div>
      </Paper>
      <Lamp size="var(--lamp)" className="reminder-lamp" />
    </div>,
    overlay,
  );
}
