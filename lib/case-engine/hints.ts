// R17. "What next?" for a stuck player: one concrete step they can take right now, in three levels from vague to
// exact. Also the authored three-level hints of a single question. Never points at anything the player cannot see.

import type { CaseFile, CaseState, HintView, Id } from '@/types/case';

import { ADVICE, REMARKS } from './assistant-lines.ts';
import type { Advice } from './assistant-lines.ts';
import { cardTitle } from './cards.ts';
import { indexCase, isAvailable, reactionKey, sceneOpen } from './rules.ts';
import { HINT_PRICE, actOf, gateProgress, hasIn, isInvestigating, stageAfter } from './state.ts';

export interface Hint {
  /** What the hint is about; the level is remembered per key. */
  key: string;
  level: number;
  text: string;
  /** Saying "you may move on" is not help with the puzzle and costs nothing. */
  costs: boolean;
}

interface NextStep {
  key: string;
  texts: Advice;
  free?: boolean;
}

export function giveHint(file: CaseFile, state: CaseState, about?: Id): Hint | undefined {
  const step = about ? deductionStep(file, state, about) : nextStep(file, state);
  if (!step) return undefined;
  const level = Math.min(3, (state.hintLevels[step.key] ?? 0) + 1);
  return { key: step.key, level, text: step.texts[level - 1], costs: !step.free };
}

/** What has been said about a question, or about what to do next. */
export function hintSoFar(file: CaseFile, state: CaseState, about?: Id): HintView | undefined {
  const step = isInvestigating(state.stage) ? (about ? deductionStep(file, state, about) : nextStep(file, state)) : undefined;
  if (!step) return undefined;
  const said = [...new Set(step.texts.slice(0, state.hintLevels[step.key] ?? 0))];
  if (said.length < new Set(step.texts).size) return { said, price: step.free ? 0 : HINT_PRICE };
  // R9: hearing it once more still brings credibility back.
  return state.credibility ? { said } : { said, price: 0 };
}

function deductionStep(file: CaseFile, state: CaseState, id: Id): NextStep | undefined {
  const deduction = indexCase(file).deductions.get(id);
  const has = hasIn(state);
  if (!deduction || has(deduction.fact.id) || !isAvailable(deduction, has, actOf(state, file))) return undefined;
  return { key: id, texts: deduction.hints };
}

export function nextStep(file: CaseFile, state: CaseState): NextStep {
  const index = indexCase(file);
  const has = hasIn(state);
  const act = actOf(state, file);
  const name = (id: Id): string => index.characters.get(id)?.name ?? '';
  const title = (id: Id): string => cardTitle(index, id);

  const stranger = file.characters.find(person => !has(person.id));
  if (stranger && file.characters.every(person => !has(person.id))) return { key: stranger.id, texts: ADVICE.firstTalk(stranger.name) };
  for (const scene of file.scenes) {
    if (!sceneOpen(index, scene, has, act)) continue;
    if (!has(scene.id)) return { key: scene.id, texts: ADVICE.scene(scene.name) };
    const left = scene.hotspots.filter(hotspot => isAvailable(hotspot, has, act) && !has(hotspot.id));
    if (left.length) return { key: left[0].id, texts: ADVICE.hotspot(scene.name, left[0].label, left.length) };
  }
  for (const evidence of file.evidence) {
    const point = has(evidence.id) && evidence.examine?.find(entry => !has(entry.id));
    if (point) return { key: point.id, texts: ADVICE.point(evidence.name, point.label) };
  }
  if (stranger) return { key: stranger.id, texts: ADVICE.stranger(stranger.name) };
  for (const topic of file.topics) {
    if (has(topic.id) || !isAvailable(topic, has, act)) continue;
    return { key: topic.id, texts: ADVICE.topic(name(topic.characterId), topic.label) };
  }
  for (const item of file.contradictions) {
    if (has(item.id) || !has(item.statementId) || !isAvailable(item, has, act)) continue;
    const card = item.cardIds.find(has);
    if (card) return { key: item.id, texts: ADVICE.contradiction(name(item.characterId), title(item.statementId), title(card)) };
  }
  for (const [i, reaction] of file.reactions.entries()) {
    if (!reaction.gives || state.tried.includes(reactionKey(i)) || !has(reaction.cardId) || !isAvailable(reaction, has, act)) continue;
    return { key: reactionKey(i), texts: ADVICE.reaction(name(reaction.characterId), title(reaction.cardId)) };
  }
  for (const deduction of file.deductions) {
    if (has(deduction.fact.id) || !isAvailable(deduction, has, act)) continue;
    if (deduction.proofs.some(proof => proof.every(has))) return { key: deduction.id, texts: ADVICE.deduction(deduction.question, deduction.hints[2]) };
  }
  const { open } = gateProgress(file, state);
  const onward = stageAfter(state.stage, file) === 'accusation' ? REMARKS.petition : REMARKS.nextAct;
  const text = open ? onward : REMARKS.review;
  return { key: open ? 'advance' : 'review', texts: [text, text, text], free: true };
}
