'use client';

import { feedback } from './feedback';

interface SwitchProps {
  label: string;
  note?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}

/** 拨片: a brass lever that slides from 关 to 开. The whole line can be pressed. */
export function Switch({ label, note, on, onChange }: SwitchProps) {
  return (
    <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => { feedback('tap'); onChange(!on); }}>
      <span>{label}{note && <small>{note}</small>}</span>
      <span aria-hidden className="switch-slot"><i>开</i><i>关</i><b className="brass brass-bright" /></span>
    </button>
  );
}
