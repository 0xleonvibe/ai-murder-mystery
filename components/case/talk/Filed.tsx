'use client';

import { useEffect, useState } from 'react';

import type { CardView } from '@/types/case';

import { Noted } from '../shell/moments/Noted';

/** As long as the seal takes to come down. */
const SEAL_MS = 420;

/** What has just been taken down goes into the file, while the conversation goes on. */
export function Filed({ statement, onDone }: { statement: CardView; onDone: () => void }) {
  const [dry, setDry] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDry(true), SEAL_MS);
    return () => clearTimeout(timer);
  }, []);
  return dry && <Noted cards={[statement]} stamped onDone={onDone} />;
}
