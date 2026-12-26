'use client';

import { useState } from 'react';

import type { Reply } from '@/lib/client/api';

/**
 * One request at a time, however often its button is tapped. After a success it stays busy: the page is about to go
 * somewhere else.
 */
export function useRequest() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** null: the one before is still on its way. */
  const send = async <T>(request: () => Promise<Reply<T>>): Promise<Reply<T> | null> => {
    if (busy) return null;
    setBusy(true);
    setProblem(null);
    const reply = await request();
    if (!reply.ok) {
      setBusy(false);
      setProblem(reply.error.message);
    }
    return reply;
  };
  /** Takes back what was said about the last try, because something about the next one has changed. */
  const clear = () => setProblem(null);
  return { busy, problem, send, clear };
}
