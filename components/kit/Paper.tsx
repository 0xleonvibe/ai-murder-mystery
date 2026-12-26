import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** `form` is the paper of the case with its lines printed on; `kraft` is what evidence tags are made of. */
export type Stock = 'paper' | 'kraft' | 'form';

export interface PaperProps extends ComponentProps<'div'> {
  stock?: Stock;
  /** Outline: a trimmed sheet, a small chit, a deckled title slip with a frame printed on it, a strip torn off a transcript, a corner-cut tag. */
  cut?: 'sheet' | 'chit' | 'slip' | 'strip' | 'tag';
  /** How far it lies above what is underneath, which decides its shadow. */
  lift?: 'flat' | 'low' | 'high';
  /** Out of the light, with all that is on it: not to be used just now. */
  dim?: boolean;
}

/** A piece of paper of any size. Its outline is a clip path, so what lies on it may stick out. */
export function Paper({ stock = 'paper', cut = 'sheet', lift = 'low', dim, className, children, ...rest }: PaperProps) {
  return (
    <div data-stock={stock} data-cut={cut} data-lift={lift} data-dim={dim || undefined} className={cn('paper', className)} {...rest}>
      {cut === 'strip' && <i aria-hidden className="paper-core" />}
      {cut === 'slip' && <i aria-hidden className="paper-frame" />}
      {children}
    </div>
  );
}
