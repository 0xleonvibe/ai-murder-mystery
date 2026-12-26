'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import type { SeatedGame } from '@/types/case';

/** Back into a game. The room may take a moment to come: `leaving`. */
export function useWayInto() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const enter = ({ code }: SeatedGame) => {
    if (leaving) return;
    setLeaving(true);
    router.push(`/room/${code}`);
  };
  return { leaving, enter };
}
