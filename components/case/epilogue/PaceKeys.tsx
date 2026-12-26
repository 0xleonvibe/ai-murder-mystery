'use client';

import { useId } from 'react';

import { feedback } from '@/components/kit';

import './PaceKeys.css';
import type { Pace } from './useReplay';

const PACES: { value: Pace; label: string }[] = [{ value: 'slow', label: '慢' }, { value: 'steady', label: '中' }, { value: 'quick', label: '快' }];

/** How fast the replay goes on: printed in a row, with a ring in red pencil round the one that counts. */
export function PaceKeys({ pace, onChange }: { pace: Pace; onChange: (pace: Pace) => void }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label="快慢" className="pace-keys">
      {PACES.map(({ value, label }) => (
        <label key={value} className="pace-key">
          <input type="radio" name={name} className="sr-only" checked={value === pace} onChange={() => { feedback('tap'); onChange(value); }} />
          {value === pace && <i aria-hidden />}
          <span>{label}</span>
        </label>
      ))}
    </div>
  );
}
