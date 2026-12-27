import { readStored, writeStored } from '@/lib/client/storage';
import type { EpilogueView } from '@/types/case';

/** Somebody has the last word, the file is closed, it can be read. */
export type Part = 'testimony' | 'closing' | 'file';

interface Kept { ending: string; part: Part }

const storageKey = (roomId: string): string => `mm:ending:${roomId}`;

/** After a wrong accusation the same room gets another ending, and that one begins at its beginning. */
const nameOf = ({ ending, accusedId }: EpilogueView): string => `${ending} ${accusedId}`;

/** The part that has not been seen to its end: with that it goes on when the page is loaded again. */
export function keptPart(roomId: string, epilogue: EpilogueView): Part | undefined {
  const kept = readStored(storageKey(roomId)) as Kept | null;
  return kept?.ending === nameOf(epilogue) ? kept.part : undefined;
}

export function keepPart(roomId: string, epilogue: EpilogueView, part: Part): void {
  writeStored(storageKey(roomId), { ending: nameOf(epilogue), part } satisfies Kept);
}
