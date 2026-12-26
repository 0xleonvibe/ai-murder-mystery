// Explanations, methods and motives leave the server under names of its own. In a case file they are letters, and an
// author who likes to put the right answer second does so in every question. The names also settle the order in which
// the options are listed. Inside the server, and in what is stored, there are only the ids of the case file.

import type { CaseAction, CaseFile, CaseView } from '@/types/case';

import { signatureOf } from '../room/secret.ts';

interface Option { id: string }

/** `question` is the id of a deduction, 'methods' or 'motives'. */
const nameOf = (roomId: string, question: string, { id }: Option): string => signatureOf(`option:${roomId}/${question}/${id}`, 'hex').slice(0, 12);

/** The view with the names in it. */
export function maskOptions(view: CaseView): CaseView {
  const masked = <T extends Option>(question: string, options: T[]): T[] =>
    options.map(option => ({ ...option, id: nameOf(view.roomId, question, option) })).sort((a, b) => (a.id < b.id ? -1 : 1));
  const { deductions, accusationForm: form } = view;
  return {
    ...view,
    deductions: deductions.map(item => (item.options ? { ...item, options: masked(item.id, item.options) } : item)),
    ...(form ? { accusationForm: { ...form, methods: masked('methods', form.methods), motives: masked('motives', form.motives) } } : {}),
  };
}

/** What a player has chosen, by the ids of the case file. Anything but a name from this room becomes an option that no question has. */
export function unmaskOptions(file: CaseFile, roomId: string, action: CaseAction): CaseAction {
  const original = (question: string, options: Option[], name: string): string => options.find(option => nameOf(roomId, question, option) === name)?.id ?? '';
  switch (action.type) {
    case 'conclude': {
      const { deductionId, optionId } = action;
      return { ...action, optionId: original(deductionId, file.deductions.find(({ id }) => id === deductionId)?.options ?? [], optionId) };
    }
    case 'accuse': {
      const { methods, motives } = file.solution;
      return { ...action, methodId: original('methods', methods, action.methodId), motiveId: original('motives', motives, action.motiveId) };
    }
    default: return action;
  }
}
