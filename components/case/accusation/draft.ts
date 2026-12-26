import { culpritWords } from '@/components/shared/culprit';
import { readStored, writeStored } from '@/lib/client/storage';
import type { CaseView, Id, ThemeKey } from '@/types/case';

/** The three blanks of the form, in the order in which they are filled in. */
export const BLANKS = ['culprit', 'method', 'motive'] as const;
export type Blank = (typeof BLANKS)[number];

export const blankLabels = (theme: ThemeKey): Record<Blank, string> => ({ culprit: culpritWords(theme).label, method: '手法', motive: '动机' });

export type Draft = Partial<Record<Blank, Id>>;

export const nextBlank = (draft: Draft): Blank | null => BLANKS.find(blank => !draft[blank]) ?? null;

/** Kept on this device: whoever goes back to look something up, or loads the page again, finds the form as it was left. */
const storageKey = (roomId: string): string => `mm:petition:${roomId}`;

export const saveDraft = (roomId: string, draft: Draft): void => writeStored(storageKey(roomId), draft);

/** What was filled in and can still be chosen: nobody is accused twice of what they have not done. */
export function savedDraft(roomId: string, form: CaseView['accusationForm']): Draft {
  const draft = (readStored(storageKey(roomId)) ?? {}) as Draft;
  const choices = { culprit: form?.suspects.filter(({ rejected }) => !rejected), method: form?.methods, motive: form?.motives };
  return Object.fromEntries(BLANKS.filter(blank => choices[blank]?.some(({ id }) => id === draft[blank])).map(blank => [blank, draft[blank]]));
}
