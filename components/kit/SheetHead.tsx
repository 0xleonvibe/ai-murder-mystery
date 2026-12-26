import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Rule } from './Rule';
import { Words } from './Words';

interface SheetHeadProps {
  title: string;
  /** In small letters after it: how many, where. Goes below it when there is no room. */
  note?: string;
  /** `head` for one of several pages, or a page next to something larger. */
  size?: 'title' | 'head';
  level?: 1 | 2 | 3;
  /** At the right end of its line. */
  children?: ReactNode;
  className?: string;
}

/** The printed head of a page: its title in wood type over a thick and a thin line. */
export function SheetHead({ title, note, size = 'title', level = 1, children, className }: SheetHeadProps) {
  const Title = `h${level}` as const;
  return (
    <header className={cn('sheet-head', className)} data-size={size}>
      <Title className={cn('woodtype', size === 'head' ? 'text-head' : 'text-title')}><Words text={title} /></Title>
      {children && <div className="sheet-head-end">{children}</div>}
      {note && <p><Words text={note} /></p>}
      <Rule />
    </header>
  );
}
