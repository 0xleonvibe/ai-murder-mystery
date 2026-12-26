// Client-safe descriptions of the cards a player holds. Only ever called for ids the player already has.

import type { CardView, CaseState, Id } from '@/types/case';

import { hasIn } from './state.ts';
import type { CaseIndex } from './rules.ts';

/** What a card is called in a sentence. */
export function cardTitle(index: CaseIndex, id: Id): string {
  return index.evidence.get(id)?.name ?? index.statements.get(id)?.text ?? index.facts.get(id)?.fact.title ?? '';
}

export function cardView(index: CaseIndex, state: CaseState, id: Id): CardView | undefined {
  const evidence = index.evidence.get(id);
  if (evidence) return { id, kind: 'evidence', title: evidence.name, brief: evidence.brief };
  const statement = index.statements.get(id);
  if (statement) {
    const has = hasIn(state);
    const lie = statement.brokenBy && has(statement.brokenBy) ? index.contradictions.get(statement.brokenBy) : undefined;
    return {
      id, kind: 'statement', title: statement.text, brief: index.characters.get(statement.characterId)?.name ?? '', characterId: statement.characterId,
      ...(statement.time ? { time: statement.time } : {}), ...(statement.at !== undefined ? { at: statement.at } : {}),
      ...(lie ? { broken: true, brokenWith: state.breaks?.[id] ?? lie.cardIds.find(has) } : {}),
    };
  }
  const fact = index.facts.get(id)?.fact;
  return fact && { id, kind: 'fact', title: fact.title, brief: fact.text };
}
