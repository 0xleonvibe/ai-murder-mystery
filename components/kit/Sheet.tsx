'use client';

import { motion } from 'motion/react';
import { useId, type ReactNode, type Ref } from 'react';

import { cn } from '@/lib/utils';

import type { Layout } from './layout';
import { Paper, type Stock } from './Paper';
import { ScrollFade } from './ScrollFade';
import { useStage } from './Stage';
import { TabbedPage } from './Tabs';

interface SheetProps {
  children: ReactNode;
  /** Names the page for screen readers. */
  label: string;
  /** Loose pages showing underneath. */
  leaves?: 0 | 1 | 2;
  /** `kraft` is an evidence tag: narrower, corners cut, with an eyelet to tie a <Cord> to. */
  stock?: Stock;
  /** Spread out over everything beside the navigation: a map, a file, a document. */
  spread?: boolean;
  /** Stays in the flow of its parent and fills it, for a screen that puts the page somewhere else. */
  flow?: boolean;
  /** The contents stand below each other in a flex column as high as the page: one of them can grow, or keep to the lower edge. */
  column?: boolean;
  /** When it turns true, something is brought down on the page, and it gives way. */
  struck?: boolean;
  /** Something lies on the page: nothing on it can be read out, scrolled or reached with the keyboard. */
  covered?: boolean;
  /** Stays at the lower edge while the page scrolls: usually <Stubs> or an <InkButton>. */
  footer?: ReactNode;
  /** The margin where the page is sewn into the file: usually <Stitches>. */
  binding?: ReactNode;
  /** Index labels along its edge: <Tabs>. */
  tabs?: ReactNode;
  eyeletRef?: Ref<HTMLElement>;
  className?: string;
}

const AWAY: Record<Layout, string> = {
  wide: 'translate(42%, 0%) rotate(3deg)',
  short: 'translate(42%, 0%) rotate(2deg)',
  tall: 'translate(0%, 52%) rotate(-2.4deg)',
};
const AT_REST = 'translate(0%, 0%) rotate(0deg)';
/** Paper is not see-through: it is there after a few frames, long before it has come to rest. */
const SHOWS = { duration: 0.07, ease: 'linear' } as const;

/**
 * The page being read. Finds its own place in every layout, slides in from that side, and leaves the same way when it
 * is removed inside an <AnimatePresence>.
 */
export function Sheet({ children, label, leaves = 2, stock = 'paper', spread, flow, column, struck, covered, footer, binding, tabs, eyeletRef, className }: SheetProps) {
  const { layout } = useStage();
  const page = useId();
  const tag = stock === 'kraft';
  const away = { transform: AWAY[layout], opacity: 0 };
  return (
    <motion.section
      aria-label={label}
      className={cn('sheet', className)}
      data-tag={tag || undefined}
      data-spread={spread || undefined}
      data-flow={flow || undefined}
      data-column={column || undefined}
      data-struck={struck || undefined}
      initial={away}
      animate={{ transform: AT_REST, opacity: 1 }}
      exit={{ ...away, transition: { duration: 0.22, ease: [0.6, 0, 0.9, 0.5], opacity: { ...SHOWS, delay: 0.15 } } }}
      transition={{ duration: 0.52, ease: [0.16, 0.84, 0.28, 1], opacity: SHOWS }}
    >
      {tabs && <div className="sheet-tabs"><TabbedPage value={page}>{tabs}</TabbedPage></div>}
      {!tag && Array.from({ length: leaves }, (_, i) => <Paper key={i} aria-hidden stock={stock} lift="flat" className="sheet-leaf" />)}
      <Paper stock={stock} cut={tag ? 'tag' : 'sheet'} lift="high" className="sheet-face" data-bound={binding ? true : undefined}>
        {tag && <i ref={eyeletRef} aria-hidden className="eyelet" />}
        {binding && <div className="sheet-binding">{binding}</div>}
        <ScrollFade className="sheet-body" inert={covered} {...(tabs ? { id: page, role: 'tabpanel', 'aria-labelledby': `${page}-tab` } : undefined)}>{children}</ScrollFade>
        {footer && <div className="sheet-footer">{footer}</div>}
      </Paper>
    </motion.section>
  );
}
