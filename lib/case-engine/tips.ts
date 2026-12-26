// One-time tutorial remarks of the assistant. The engine decides when a moment has come; the case supplies the words.

import type { CaseFile, CaseState, Tip, TipKey } from '@/types/case';

import { indexCase, isAvailable } from './rules.ts';
import { actOf, gateProgress, hasIn, isInvestigating } from './state.ts';

/** Moments in the order in which they matter when several arrive at once; the others wait for the next action. */
export function dueTip(file: CaseFile, state: CaseState): Tip | undefined {
  const index = indexCase(file);
  const has = hasIn(state);
  const act = actOf(state, file);
  const held = (ids: Iterable<string>): boolean => [...ids].some(has);
  const investigating = isInvestigating(state.stage);
  const moments: [TipKey, () => boolean][] = [
    ['showdown', () => state.stage === 'showdown'],
    ['first_scene', () => investigating && held(index.scenes.keys())],
    ['first_evidence', () => investigating && held(index.evidence.keys())],
    ['first_interview', () => investigating && held(index.characters.keys())],
    ['first_statement', () => investigating && held(index.statements.keys())],
    ['first_confront', () => investigating && file.contradictions.some(item => !has(item.id) && has(item.statementId) && has(item.characterId) && item.cardIds.some(has) && isAvailable(item, has, act))],
    ['first_deduction', () => investigating && file.deductions.some(item => !has(item.fact.id) && isAvailable(item, has, act) && item.proofs.some(proof => proof.every(has)))],
    ['can_advance', () => state.stage === 'act1' && Boolean(file.interlude) && gateProgress(file, state).open],
    ['can_accuse', () => investigating && !(state.stage === 'act1' && file.interlude) && gateProgress(file, state).open],
  ];
  for (const [key, reached] of moments) {
    const text = file.assistant.tips[key];
    if (text && !state.tipsShown.includes(key) && reached()) return { key, text };
  }
  return undefined;
}
