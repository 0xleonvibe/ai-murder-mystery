'use client';

import type { ReactNode } from 'react';

import { Art, Paper, Rule, useStage } from '@/components/kit';
import brand from '@/data/assets/brand.json';
import { cn } from '@/lib/utils';

import './DeadEnd.css';

interface DeadEndProps {
  title: string;
  /** What happened, and what can be done about it. */
  text: string;
  /** Water has got at the paper: nothing is lost, but this page cannot be read. */
  damp?: boolean;
  /** The ways on from here. */
  children: ReactNode;
}

/** Something is in the way of the game: the desk with its lamp out, and a note that says why. */
export function DeadEnd({ title, text, damp, children }: DeadEndProps) {
  const { layout } = useStage();
  return (
    <>
      <Art asset={brand.cover[layout === 'tall' ? 'tall' : 'wide'].dark} />
      <div className="dead-end">
        <Paper lift="high" role="alert" className={cn('dead-end-note', damp && 'dead-end-damp')}>
          <h1 className="woodtype text-title">{title}</h1>
          <Rule className="mt-2" />
          <p className="my-4 text-body font-semibold text-balance">{text}</p>
          {children}
        </Paper>
      </div>
    </>
  );
}
