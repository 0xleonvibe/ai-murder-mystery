// What the NPCs of a room have to say goes one after the other, so that their words never get mixed up on the way.

// On globalThis, because modules are loaded again during development.
const globalForLock = globalThis as unknown as { __roomTurnLocks?: Map<string, Promise<void>> };
/** When the last turn of every room will be over. */
const ends = (globalForLock.__roomTurnLocks ??= new Map<string, Promise<void>>());

/** Runs `turn` once all the earlier ones in this room are over, however they ended. */
export function runExclusive<T>(roomId: string, turn: () => Promise<T>): Promise<T> {
  const running = (ends.get(roomId) ?? Promise.resolve()).then(turn);
  const end: Promise<void> = running.then(() => {}, () => {}).then(() => {
    if (ends.get(roomId) === end) ends.delete(roomId);
  });
  ends.set(roomId, end);
  return running;
}
