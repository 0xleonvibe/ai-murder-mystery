'use client';

import { useId, useRef, type CSSProperties } from 'react';

import { feedback } from './feedback';

interface SliderProps {
  label: string;
  /** 0–1 */
  value: number;
  onChange: (value: number) => void;
}

/** 旋钮: a brass knob on a milled track. It clicks at every twentieth, as loud as the effects are set. */
export function Slider({ label, value, onChange }: SliderProps) {
  const id = useId();
  /** The browser moves the knob as soon as it is touched, even when the finger then goes on to scroll the page. */
  const before = useRef(value);
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        max={100}
        step={5}
        value={Math.round(value * 100)}
        style={{ '--at': value } as CSSProperties}
        onPointerDown={() => { before.current = value; }}
        onPointerCancel={() => onChange(before.current)}
        onChange={event => { feedback('type'); onChange(Number(event.target.value) / 100); }}
      />
    </div>
  );
}
