// What stands on the page of an interview, worked out from what the server tells. Pure functions, no React.

import type { Outcome } from '@/lib/client/moments';
import type { CardView, CaseView, DialogueLine, Emotion, Id, SuspectView } from '@/types/case';

/** `records` names the statement that was taken down from this line. */
export interface Line extends DialogueLine {
  id: string;
  /** Said off the cuff: colour, never testimony. */
  improvised?: boolean;
  /** Which detective asked. */
  byPublicId?: string;
}

/** One question and what is said in return. */
export interface Exchange {
  id: string;
  /** Goes straight into the small print: the answer is what counts. */
  asked: Line[];
  lines: Line[];
  /** More words are on their way. */
  arriving?: boolean;
  /** What the assistant thinks of it. */
  aside?: string;
  shock?: Shock;
}

const personIn = ({ suspects }: CaseView, id: Id) => suspects.find(person => person.id === id)!;
export const cardsOf = ({ evidence, statements, facts }: CaseView): CardView[] => [...evidence, ...statements, ...facts];
export const wordsOf = ({ statements }: CaseView, person: Id): CardView[] => statements.filter(card => card.characterId === person);

/** Everything said to somebody so far, without the assistant's remarks in between. */
export function linesOf(view: CaseView, person: Id): Line[] {
  const words = new Set(wordsOf(view, person).map(card => card.id));
  return personIn(view, person).thread
    .filter(({ speaker }) => speaker !== view.case.assistant.id)
    .map(({ cardIds, ...line }) => ({ ...line, records: line.speaker === 'detective' ? undefined : cardIds?.find(card => words.has(card)) }));
}

/** Whether somebody else has asked them something since `past` was written down. */
export function hasNews(view: CaseView, person: Id, past: Line[]): boolean {
  const others = new Set(view.detectives.filter(({ isSelf }) => !isSelf).map(({ publicId }) => publicId));
  const known = new Set(past.map(({ id }) => id));
  return personIn(view, person).thread.some(({ id, byPublicId = '' }) => others.has(byPublicId) && !known.has(id));
}

/** An outcome as it is written on the page. `asked` stands there already; without it, the outcome begins with it. */
export function exchangeOf({ id, lines, gained }: Outcome, person: Id, asked: Line[] = []): Exchange {
  const taken = gained.filter(card => card.characterId === person).map(card => card.id);
  const unnamed = taken.find(card => !lines.some(line => line.records === card));
  const written = lines.map((line, i): Line => ({
    ...line,
    id: `${id}-${i}`,
    records: taken.find(card => card === line.records) ?? (i === lines.length - 1 ? unnamed : undefined),
  }));
  const question = written[0]?.speaker === 'detective' ? 1 : 0;
  return { id, asked: asked.length ? asked : written.slice(0, question), lines: written.slice(question) };
}

/** A remark of the assistant that ends the record so far. */
export function asideIn(view: CaseView, person: Id): string | undefined {
  const last = personIn(view, person).thread.at(-1);
  return last?.speaker === view.case.assistant.id ? last.text : undefined;
}

/** What is left for the performance layer: statements are filed from the page they are written on. */
export function restOf(outcome: Outcome, { lines }: Exchange): Outcome {
  return { ...outcome, gained: outcome.gained.filter(card => !lines.some(line => line.records === card.id)) };
}

/** Cards that were held against a statement, and did not fit or did not quite. */
export function triedOn({ tried }: SuspectView, claim: Id | undefined): Record<'wrong' | 'near', Id[]> {
  const pairs = tried.filter(({ statementId }) => statementId === claim);
  const cards = (near: boolean) => pairs.filter(pair => Boolean(pair.near) === near).map(({ cardId }) => cardId);
  return { wrong: cards(false), near: cards(true) };
}

// ───────────────────────── faces ─────────────────────────

/** How somebody looks after a lie was broken, and for how many more answers. */
interface Shock {
  face: Emotion;
  left: number;
}

const SHAKEN_FOR = 3;
const CALM: readonly (Emotion | undefined)[] = [undefined, 'neutral', 'smile'];

export function shockOf(view: CaseView, person: Id): Shock | undefined {
  const words = new Set(wordsOf(view, person).map(card => card.id));
  // The first card of such an entry is the statement, the second one is what it was broken with.
  const blow = view.log.findLast(({ kind, cardIds }) => kind === 'break' && words.has(cardIds?.[0] ?? ''));
  if (!blow) return undefined;
  const answers = personIn(view, person).thread.filter(line => line.speaker === person);
  const left = SHAKEN_FOR - answers.filter(line => line.at > blow.at).length;
  const face = answers.findLast(line => line.at === blow.at && !CALM.includes(line.emotion))?.emotion ?? 'guarded';
  return left > 0 ? { face, left } : undefined;
}

/** The face that goes with a line. undefined: only others have spoken so far. */
export function faceAt({ lines, shock }: Exchange, index: number, person: Id): Emotion | undefined {
  const own = lines.slice(0, index + 1).filter(line => line.speaker === person);
  const emotion = own.at(-1)?.emotion;
  return shock && own.length <= shock.left && CALM.includes(emotion) ? shock.face : emotion;
}
