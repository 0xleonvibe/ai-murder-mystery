'use client';

import { useCallback, useEffect, useState } from 'react';

import { act, useConnection } from '@/lib/client/case-store';
import { useOwnLines } from '@/lib/client/moments';
import type { DialogueLine, SceneView } from '@/types/case';

/**
 * What the place looks like, told the first time somebody comes in, and once more whenever the player asks for it.
 * Coming in takes the server, and only then its suspicious spots are known. So it is tried again as soon as a lost
 * connection is back, and with `comeIn`.
 */
export function useArrival({ id, visited, description }: SceneView) {
  const [arrival, setArrival] = useOwnLines();
  const [again, setAgain] = useState<DialogueLine[] | null>(null);
  const connected = useConnection() === 'ready';
  const comeIn = useCallback(() => { void act({ type: 'visit', sceneId: id }).then(setArrival); }, [id, setArrival]);
  useEffect(() => {
    if (!visited && connected) comeIn();
  }, [visited, connected, comeIn]);

  return {
    /** null: nobody is speaking. */
    telling: arrival?.lines ?? again,
    isFirst: arrival !== null,
    comeIn,
    tellAgain: () => setAgain(description ? [{ speaker: 'narrator', text: description }] : null),
    endTelling() {
      setArrival(null);
      setAgain(null);
    },
  };
}
