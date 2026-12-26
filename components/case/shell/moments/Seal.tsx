'use client';

import { useEffect, useState } from 'react';

import { Stamp, type StampKind } from '@/components/kit';
import { cn } from '@/lib/utils';

interface SealProps {
  kind: StampKind;
  /** ms until it comes down: the paper has to lie still by then. */
  after: number;
  corner?: boolean;
  className?: string;
}

/** A <Stamp> strikes, and is heard, as soon as it is animated. This one only keeps its place until its time has come. */
export function Seal({ kind, after, corner, className }: SealProps) {
  const [due, setDue] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDue(true), after);
    return () => clearTimeout(timer);
  }, [after]);
  return <Stamp kind={kind} corner={corner} animate={due} className={cn(className, !due && 'invisible')} />;
}
