import type { CardView, CaseView, Id } from '@/types/case';

/**
 * The card a statement was disproved with. The view does not say so directly: the log does, for as long as the entry is
 * kept, and so does the record of the conversation, where the card is noted with the words it was held up with.
 */
export function brokenBy({ log, suspects, evidence, statements, facts }: CaseView, statement: CardView): CardView | undefined {
  const logged = log.find(({ kind, cardIds }) => kind === 'break' && cardIds?.[0] === statement.id)?.cardIds?.[1];
  const thread = suspects.find(({ id }) => id === statement.characterId)?.thread ?? [];
  const said = thread.findLast(({ speaker, text, cardIds }) => speaker === 'detective' && cardIds?.length === 1 && text.includes(`「${statement.title}」`));
  const proof: Id | undefined = logged ?? said?.cardIds?.[0];
  return [...evidence, ...statements, ...facts].find(({ id }) => id === proof);
}
