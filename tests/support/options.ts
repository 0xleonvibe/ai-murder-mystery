// In a room, explanations, methods and motives go by names that only its view tells (lib/cases/option-ids.ts). Whoever
// plays by the case file finds them the way a person does: by their text.

import type { CaseAction, CaseFile, CaseView } from '@/types/case';

import { wordless } from '../../lib/cases/wordless.ts';

interface Option { id: string; text: string }

/** Whether an action names an option, so that somebody has to look at the room first. */
export const isChoice = ({ type }: CaseAction): boolean => type === 'conclude' || type === 'accuse';

/** The same action for this room. What the view does not offer keeps its id, and the server refuses it. */
export function asOffered(action: CaseAction, file: CaseFile, view: CaseView): CaseAction {
  const offeredId = (id: string, options: Option[] = [], offered: Option[] = []): string => {
    // With MM_WORDLESS=1 a server shows other words than the file.
    const texts = [options, wordless(options)].map(list => list.find(option => option.id === id)?.text);
    return offered.find(({ text }) => texts.includes(text))?.id ?? id;
  };
  switch (action.type) {
    case 'conclude': {
      const [authored, shown] = [file.deductions, view.deductions].map(list => list.find(({ id }) => id === action.deductionId)?.options);
      return { ...action, optionId: offeredId(action.optionId, authored, shown) };
    }
    case 'accuse': {
      const { solution } = file, form = view.accusationForm;
      return { ...action, methodId: offeredId(action.methodId, solution.methods, form?.methods), motiveId: offeredId(action.motiveId, solution.motives, form?.motives) };
    }
    default: return action;
  }
}
