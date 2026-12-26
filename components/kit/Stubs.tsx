'use client';

import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Dab } from './Dab';
import { Perforation } from './Rule';
import { useControl } from './useControl';

interface StubsProps {
  children: ReactNode;
  /** The foot of the page lies in the dark: not now, for all of them. */
  dim?: boolean;
  className?: string;
}

/** The perforated row of tear-off stubs along the lower edge of a page: what you can do with it. */
export function Stubs({ children, dim, className }: StubsProps) {
  return (
    <div className={cn('stubs', className)} data-dim={dim || undefined}>
      <Perforation className="stubs-edge" />
      {children}
    </div>
  );
}

interface StubProps {
  label: string;
  note?: string;
  /** `zhu` is the one move on the screen that cannot be taken back. */
  tone?: 'plain' | 'zhu';
  /** Set = not available. The stub is pressed blind into the paper and a tap shows this text. */
  disabledReason?: string;
  /** Its panel is open. */
  active?: boolean;
  /** Something new behind it. */
  fresh?: boolean;
  onPress: () => void;
}

export function Stub({ label, note, tone = 'plain', disabledReason, active, fresh, onPress }: StubProps) {
  const control = useControl(onPress, disabledReason);
  return (
    <button type="button" className="stub" data-tone={tone} aria-expanded={active} {...control}>
      <span className="stub-piece">
        {tone === 'zhu' && <i className="zhu-block" />}
        <span className="stub-label">{label}</span>
        {note && <span className="stub-note">{note}</span>}
      </span>
      {fresh && <Dab />}
    </button>
  );
}
