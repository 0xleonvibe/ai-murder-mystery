// Word that the server can be reached again, for whatever could not be fetched in the meantime and is worth another try.
// The browser only notices a break of its own network. That the server was out of reach is noticed by the room, see
// room-sync.ts.

const waiting = new Set<() => void>();

export function reconnected(): void {
  for (const run of [...waiting]) run();
}

/** Runs every time. The returned function stops it. */
export function onReconnect(run: () => void): () => void {
  waiting.add(run);
  window.addEventListener('online', run);
  return () => {
    waiting.delete(run);
    window.removeEventListener('online', run);
  };
}
