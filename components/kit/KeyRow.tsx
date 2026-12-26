'use client';

import { useId } from 'react';

import { cn } from '@/lib/utils';

import { feedback } from './feedback';

interface KeyRowProps<V extends string | number> {
  label: string;
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
}

/** 琴键: a row of brass keys of which one is always down. For two to five short words. */
export function KeyRow<V extends string | number>({ label, options, value, onChange }: KeyRowProps<V>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="key-row">
      <span aria-hidden>{label}</span>
      <span className="keys">
        {options.map(option => (
          <label key={option.value} className={cn('key brass', option.value === value && 'brass-bright')}>
            <input type="radio" name={name} className="sr-only" checked={option.value === value} onChange={() => { feedback('tap'); onChange(option.value); }} />
            {option.label}
          </label>
        ))}
      </span>
    </div>
  );
}
