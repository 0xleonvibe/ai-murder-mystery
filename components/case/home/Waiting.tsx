import type { ReactNode } from 'react';

import { Lamp, Paper } from '@/components/kit';
import { cn } from '@/lib/utils';

import './Waiting.css';

/** What is being waited for. Shows up only when that takes longer than a moment. */
export function Waiting({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Paper cut="chit" lift="low" role="status" className={cn('waiting', className)}>
      <Lamp busy size={46} />
      <span>{children}</span>
    </Paper>
  );
}
