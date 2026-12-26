'use client';

import { useId, useState } from 'react';

import { CODE_LENGTH } from '@/lib/limits';
import { cn } from '@/lib/utils';

import { feedback } from './feedback';

interface LockWheelsProps {
  value: string;
  onChange: (value: string) => void;
  /** Called with a complete code. */
  onSubmit: (code: string) => void;
  /** Looking for the room. */
  busy?: boolean;
}

/** One letter on each wheel, where there is no room for the label beside them. */
const HINT = '输入房间码';
const CODE = new RegExp(`\\b[A-Z0-9]{${CODE_LENGTH}}\\b`, 'g');

/** What of a text can stand on the wheels. A pasted message may have a whole address round the code. */
function codeIn(text: string): string {
  const plain = text.normalize('NFKC').toUpperCase();
  return plain.match(CODE)?.at(-1) ?? plain.replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

/** 房间码: a brass lock with five letter wheels. The screen gives it its width. */
export function LockWheels({ value, onChange, onSubmit, busy = false }: LockWheelsProps) {
  const id = useId();
  /** The field as an input method has it. Written over in the middle of its work, it would type everything again. */
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft === null ? value : codeIn(draft);
  const ready = value.length === CODE_LENGTH && !busy;
  const type = (text: string, composing: boolean) => {
    const code = codeIn(text);
    if (code !== shown) feedback(code.length === CODE_LENGTH ? 'unlock' : 'type');
    setDraft(composing ? text : null);
    if (!composing && code !== value) onChange(code);
  };
  return (
    <form
      className="lock brass"
      onSubmit={event => {
        event.preventDefault();
        feedback(ready ? 'confirm' : 'locked', ready ? 'tap' : 'warning');
        if (ready) onSubmit(value);
      }}
    >
      <label htmlFor={id}>房间码</label>
      <span className="wheels">
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <i key={i} aria-hidden className="wheel" data-next={i === shown.length || undefined}>
            {shown ? shown[i] && <Letter key={shown[i]} sign={shown[i]} /> : <span className="wheel-hint">{HINT[i]}</span>}
          </i>
        ))}
        <input
          id={id}
          value={draft ?? value}
          inputMode="email" // brings up Latin letters, whatever language the keyboard is set to
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          onChange={event => type(event.target.value, (event.nativeEvent as InputEvent).isComposing)}
          onCompositionEnd={event => type(event.currentTarget.value, false)}
        />
      </span>
      <button type="submit" className="lock-open" aria-disabled={!ready || undefined}>加入</button>
    </form>
  );
}

/** A code that is only shown, on the same wheels it has to be set on. */
export function Wheels({ code, className }: { code: string; className?: string }) {
  return (
    <span role="img" aria-label={`房间码 ${[...code].join(' ')}`} className={cn('wheels', className)}>
      {[...code].map((sign, i) => <i key={i} className="wheel"><Letter sign={sign} /></i>)}
    </span>
  );
}

/** The two widest of the alphabet are set narrower, or they would touch the edges of their wheel. */
const Letter = ({ sign }: { sign: string }) => <b data-wide={'MW'.includes(sign) || undefined}>{sign}</b>;
