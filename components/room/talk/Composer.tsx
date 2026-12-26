'use client';

import { useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

import { Field, Stub, Stubs, useStage } from '@/components/kit';
import { useDraft } from '@/lib/client/classic/store';
import { useKeyboardInset } from '@/lib/client/use-keyboard-inset';
import { SPEECH_LENGTH } from '@/lib/limits';

interface ComposerProps {
  /** The conversation it writes to. */
  to: string;
  label: string;
  placeholder: string;
  onSend: (text: string) => void;
  /** The last line is still on its way. */
  busy: boolean;
  /** Set when nobody may write now: why. */
  closed?: string;
  /** More <Stub>s. */
  children?: ReactNode;
}

/** The line to write on. A phone on its side has no height to spare: there it folds away behind a stub. */
export function Composer({ to, label, placeholder, onSend, busy, closed, children }: ComposerProps) {
  const { layout } = useStage();
  const typing = useKeyboardInset() > 0;
  const [text, setText] = useDraft(to);
  const [unfolded, setUnfolded] = useState(false);
  const line = useRef<HTMLDivElement>(null);
  const folds = layout === 'short';

  const unfold = () => {
    // Safari only brings up the keyboard for a field that is focused within the tap itself.
    flushSync(() => setUnfolded(true));
    line.current?.querySelector('input')?.focus();
  };
  const onBlur = (event: FocusEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setUnfolded(false);
  };

  const writing = closed === undefined && (!folds || unfolded || text !== '');
  return (
    <>
      {closed !== undefined && <p className="classic-composer-closed">{closed}</p>}
      {writing && (
        <div ref={line} className="classic-composer-line" onBlur={onBlur}>
          <Field label={label} hideLabel placeholder={placeholder} value={text} onChange={setText} maxLength={SPEECH_LENGTH} onSubmit={onSend} submitLabel="说" busy={busy} />
        </div>
      )}
      {!typing && !(folds && writing) && (children || folds) && (
        <Stubs>
          {folds && closed === undefined && <Stub label="发言" onPress={unfold} />}
          {children}
        </Stubs>
      )}
    </>
  );
}
