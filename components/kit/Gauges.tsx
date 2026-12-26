import type { CSSProperties } from 'react';

import { cn } from '@/lib/utils';

/** Some of a few: brass studs that keep their shine, and an empty socket for each one that is gone. */
export function Studs({ lit, of, label, className }: { lit: number; of: number; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn('studs', className)}>
      {Array.from({ length: of }, (_, i) => <i key={i} className="stud" data-lit={i < lit || undefined} />)}
    </span>
  );
}

/** How far along, 0–1: a red thread on a ruler. Without `label` a screen reader passes over it. */
export function Scale({ at, label, className }: { at: number; label?: string; className?: string }) {
  return (
    <span
      role={label && 'img'}
      aria-label={label}
      aria-hidden={!label || undefined}
      className={cn('scale', className)}
      style={{ '--at': Math.min(1, Math.max(0, at)) } as CSSProperties}
    >
      <i />
    </span>
  );
}
