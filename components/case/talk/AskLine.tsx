'use client';

import { useImperativeHandle, useRef, type MouseEvent, type Ref } from 'react';

import { feedback, Field, Icon, Perforation } from '@/components/kit';
import { useHold } from '@/lib/client/moments';
import { QUESTION_LENGTH } from '@/lib/limits';
import type { Id } from '@/types/case';

import { useView } from '../useView';
import './AskLine.css';
import { useUnsent } from './unsent';

interface AskLineProps {
  person: Id;
  /** An answer is on its way, or being read. */
  busy: boolean;
  onAsk: (text: string) => Promise<boolean>;
  onClose: () => void;
  /** What is written on. */
  ref: Ref<HTMLInputElement>;
}

/** A button that takes the focus out of the field brings the keyboard down, and is gone from under the finger by then. */
const keepKeyboard = (event: MouseEvent) => {
  if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
};

/** Whoever has not written another letter for so long is doing something else. */
const WRITING_MS = 30_000;

/** 自由提问: instead of the stubs there is a line of manuscript paper to write on. */
export function AskLine({ person, busy, onAsk, onClose, ref }: AskLineProps) {
  const { llm, roomId } = useView();
  const { text, write, takeBack } = useUnsent(`${roomId}/${person}`);
  useHold(text, WRITING_MS);
  const root = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => root.current!.querySelector('input')!, []);

  const ask = async (question: string) => {
    // The keyboard would cover the answer.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    write('');
    if (!await onAsk(question)) takeBack(question);
  };

  return (
    <div ref={root} className="talk-ask" onMouseDown={keepKeyboard}>
      <Perforation className="talk-ask-edge" />
      <button type="button" aria-label="收起，不问了" onClick={() => { feedback('back'); onClose(); }}><Icon name="back" /></button>
      <Field
        label="自由提问"
        hideLabel
        value={text}
        onChange={write}
        placeholder={llm === 'offline' ? '不太想闲聊，挑个话题问吧' : '想问什么，写在这里'}
        maxLength={QUESTION_LENGTH}
        submitLabel="问"
        busy={busy}
        onSubmit={ask}
      />
    </div>
  );
}
