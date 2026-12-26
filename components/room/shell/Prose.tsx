import type { ReactNode } from 'react';

import { Tied } from '@/components/kit';
import { cn } from '@/lib/utils';

import './shell.css';

interface ProseProps {
  text: string;
  /** Stands before the first word. */
  lead?: ReactNode;
  className?: string;
}

/** Running text, with the line breaks it was written with. */
export function Prose({ text, lead, className }: ProseProps) {
  return <p className={cn('classic-prose', className)}>{lead}<Tied text={text} /></p>;
}
