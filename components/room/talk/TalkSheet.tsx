'use client';

import type { ReactNode } from 'react';

import { feedback, Paper, Rule, ScrollFade, Sheet } from '@/components/kit';
import { useKeyboardInset } from '@/lib/client/use-keyboard-inset';

import './talk.css';
import { useStickToEnd } from './use-stick-to-end';

interface TalkSheetProps {
  label: string;
  /** Printed small above the title. */
  form: string;
  title: ReactNode;
  children: ReactNode;
  /** The line to write on and what else there is to do. */
  footer: ReactNode;
}

/** A page of a transcript: its heading stays while the conversation runs below it, and it always has the same size. */
export function TalkSheet({ label, form, title, children, footer }: TalkSheetProps) {
  const { content, missed, toEnd } = useStickToEnd();
  const typing = useKeyboardInset() > 0;
  return (
    <Sheet
      label={label}
      className={typing ? 'classic-talk-sheet classic-talk-typing' : 'classic-talk-sheet'}
      footer={
        <div className="relative">
          {missed && (
            <button type="button" className="classic-talk-missed" onClick={() => { feedback('tap'); toEnd(); }}>
              <Paper cut="chit" className="px-3.5 pt-[3px] pb-1">下面有新话</Paper>
            </button>
          )}
          {footer}
        </div>
      }
    >
      <div className="classic-talk-page">
        <header className="classic-talk-head">
          <p className="printed">{form}</p>
          <h1 className="classic-talk-title">{title}</h1>
          <Rule className="mt-1.5" />
        </header>
        <ScrollFade className="classic-talk-lines"><div ref={content}>{children}</div></ScrollFade>
      </div>
    </Sheet>
  );
}
