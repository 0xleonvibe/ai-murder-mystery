'use client';

import { useId, useRef, type KeyboardEvent } from 'react';

import { feedback } from './feedback';
import { useStage } from './Stage';

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  /** The label is only read out. */
  hideLabel?: boolean;
} & ({ onSubmit?: undefined } | {
  /** The button at the end of the line, or Enter, unless an input method is still composing. Never with an empty line. */
  onSubmit: (value: string) => void;
  /** 「问」 */
  submitLabel: string;
  /** Waiting for the answer to the last one. */
  busy?: boolean;
});

/** The count of letters left appears when there are this few. */
const SHORT_OF = 10;

/** A writing line on manuscript paper. */
export function Field({ label, value, onChange, placeholder, maxLength, hideLabel, ...submit }: FieldProps) {
  const { remark } = useStage();
  const id = useId();
  const line = useRef<HTMLInputElement>(null);
  const text = value.trim();
  const left = maxLength === undefined ? Infinity : maxLength - value.length;
  const ready = submit.onSubmit !== undefined && text !== '' && !submit.busy;
  const send = () => {
    if (ready) {
      feedback('confirm');
      submit.onSubmit(text);
    } else if (text === '') line.current?.focus();
    else if (line.current) {
      feedback('locked', 'warning');
      remark('正在等上一句的回答', line.current);
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // keyCode 229: still inside an input method. Safari reports the end of the composition before this event.
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (submit.onSubmit) send();
    else event.currentTarget.blur();
  };
  return (
    <div className="field">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'printed'}>{label}</label>
      <span className="field-entry">
        <input
          ref={line}
          id={id}
          className="field-line"
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete="off"
          enterKeyHint={submit.onSubmit ? 'send' : 'done'}
          onChange={event => onChange(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {left <= SHORT_OF && <span className="field-left">还能写 {left} 字</span>}
      </span>
      {submit.onSubmit && <button type="button" className="field-submit" aria-disabled={!ready || undefined} onClick={send}>{submit.submitLabel}</button>}
    </div>
  );
}
