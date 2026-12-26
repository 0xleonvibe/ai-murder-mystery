import { useEffect, useState } from 'react';

import { onReconnect } from '@/lib/client/reconnect';
import { wait } from '@/lib/math';

import { loadPicture } from './picture';

/** After so long a picture that has not come is asked for again. Then only a new connection helps. */
const WAITS_MS = [1000, 4000, 12_000];

/**
 * For a picture that may not arrive. After `onLost` it is asked for again, and as soon as it is here `take` is another
 * number: as the `key` of the <img> it makes the browser draw the picture after all.
 */
export function useSecondTake(src: string | undefined): { isLost: boolean; take: number; onLost: () => void } {
  const [lost, setLost] = useState<string>();
  const [take, setTake] = useState(0);
  const isLost = src !== undefined && src === lost;

  useEffect(() => {
    if (!isLost) return;
    /** Only the latest counts. */
    let round = 0;
    const ask = async () => {
      const mine = ++round;
      for (const ms of WAITS_MS) {
        await wait(ms);
        if (mine !== round) return;
        const isHere = await loadPicture(src).then(() => true, () => false);
        if (mine !== round) return;
        if (!isHere) continue;
        setLost(undefined);
        setTake(now => now + 1);
        return;
      }
    };
    void ask();
    const stopListening = onReconnect(() => void ask());
    return () => {
      round++;
      stopListening();
    };
  }, [src, isLost]);

  return { isLost, take, onLost: () => setLost(src) };
}
