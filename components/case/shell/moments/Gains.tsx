'use client';

import { useState } from 'react';

import type { CardView } from '@/types/case';

import { Finds } from './Finds';
import { Noted } from './Noted';

interface GainsProps {
  /** Evidence and conclusions. */
  finds: CardView[];
  statements: CardView[];
  onDone: () => void;
}

/** New cards. Things are held up for a look, words go into the file on their own. */
export function Gains({ finds, statements, onDone }: GainsProps) {
  const [looking, setLooking] = useState(finds.length > 0);
  if (looking) return <Finds cards={finds} onDone={() => (statements.length ? setLooking(false) : onDone())} />;
  return <Noted cards={statements} onDone={onDone} />;
}
