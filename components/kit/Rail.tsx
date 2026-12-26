'use client';

import { cn } from '@/lib/utils';

import { Dab } from './Dab';
import { feedback } from './feedback';

interface RailItem<K extends string = string> {
  id: K;
  label: string;
  /** Something new inside. */
  fresh?: boolean;
}

interface RailProps<K extends string> {
  items: readonly RailItem<K>[];
  current: K | null;
  onGo: (id: K) => void;
}

/** Navigation: sorts of type locked in a composing stick, down the left side or along the bottom. */
export function Rail<K extends string>({ items, current, onGo }: RailProps<K>) {
  return (
    <nav aria-label="调查" className="rail brass">
      {items.map(item => (
        <button
          key={item.id}
          type="button"
          className={cn('sort brass', item.id === current && 'brass-bright')}
          aria-current={item.id === current ? 'page' : undefined}
          onClick={() => { feedback('page'); onGo(item.id); }}
        >
          <span>{item.label}</span>
          {item.fresh && <Dab />}
        </button>
      ))}
    </nav>
  );
}
