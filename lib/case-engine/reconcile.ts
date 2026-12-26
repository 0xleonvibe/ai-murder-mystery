// A saved game outlives the version of the case it was begun with. Afterwards cards, people or rounds of the showdown can
// be gone or go by other ids. What no longer exists is forgotten, and what the players have done hands out what it hands
// out by now, since nobody can do it a second time. A game that fits its case stays as it is. Pure, no I/O.

import type { CaseFile, CaseState, Gains, Id } from '@/types/case';

import { accusationKey, gainIds, indexCase, isCard, matchesProof, openToken, reactionKey } from './rules.ts';
import { actOf, gateProgress, investigationStage } from './state.ts';

export function reconcile(file: CaseFile, saved: CaseState): CaseState {
  const { characters, scenes, hotspots, evidence, points, statements, topics, contradictions, facts, deductions } = indexCase(file);
  const things = [characters, scenes, hotspots, evidence, points, statements, topics, contradictions, facts];
  const exists = (id: Id): boolean => things.some(kind => kind.has(id)) || file.scenes.some(scene => openToken(scene.id) === id);
  const held = new Set(saved.unlocked.filter(exists));
  const has = (id: Id): boolean => held.has(id);
  const grant = (source: { gives?: Gains } | undefined): void => gainIds(source?.gives).forEach(id => held.add(id));

  const state = { ...saved };
  if (!file.interlude && ['interlude', 'act2'].includes(state.stage)) state.stage = 'act1';
  if (!['briefing', 'prologue'].includes(state.stage)) grant(file.prologue);
  if (actOf(state, file) === 2) grant(file.interlude);
  for (const { hotspot } of hotspots.values()) if (has(hotspot.id)) grant(hotspot);
  for (const { point } of points.values()) if (has(point.id)) grant(point);
  for (const step of [...file.topics, ...file.contradictions]) if (has(step.id)) grant(step);

  const reactions = new Map(file.reactions.map((reaction, i) => [reactionKey(i), reaction]));
  /** Whether an attempt is still what it was: a card that somebody has seen, a mistake, or a guess that comes too early. */
  const stands = (key: string): boolean => {
    const reaction = reactions.get(key);
    if (reaction) return has(reaction.characterId) && has(reaction.cardId);
    const accused = file.characters.find(({ id }) => accusationKey(id) === key);
    if (accused) return accused.id !== file.solution.culpritId;
    const [, tooEarly, what, which] = /^(near:)?(\w+)[+:](\w+)$/.exec(key) ?? [];
    const question = deductions.get(what);
    if (question) return question.options.some(({ id, correct }) => id === which && !correct);
    const round = file.showdown.rounds.find(({ id }) => id === what);
    if (round) return has(which) && !round.cardIds.includes(which);
    const isAnswer = file.contradictions.some(({ statementId, cardIds }) => statementId === what && cardIds.includes(which));
    return has(what) && has(which) && isAnswer === Boolean(tooEarly);
  };
  state.tried = saved.tried.filter(stands);
  for (const key of state.tried) grant(reactions.get(key));
  state.unlocked = [...held];

  state.proofs = Object.fromEntries(Object.entries(saved.proofs).filter(([id, cards]) => {
    const question = deductions.get(id);
    return question && matchesProof(question, cards);
  }));
  if (saved.breaks) state.breaks = Object.fromEntries(Object.entries(saved.breaks).filter(pair => pair.every(has)));
  // The first card of an entry has a meaning of its own, so it is all of them or none.
  const legible = <T extends { cardIds?: Id[] }>(entries: T[]): T[] =>
    entries.map(entry => (entry.cardIds?.every(id => isCard(indexCase(file), id)) ?? true ? entry : { ...entry, cardIds: undefined }));
  state.log = legible(saved.log);
  state.threads = Object.fromEntries(Object.entries(saved.threads).map(([id, thread]) => [id, legible(thread)]));

  // The view of a showdown names the culprit, whom these players may not have found.
  if (state.accusation && !characters.has(state.accusation.culpritId)) delete state.accusation;
  if (state.stage === 'showdown' && state.accusation?.culpritId !== file.solution.culpritId) state.stage = 'accusation';
  if (state.stage === 'accusation' || state.stage === 'showdown') {
    // Nobody gets this far without an answer to every round.
    const back = investigationStage(file);
    if (!gateProgress(file, { ...state, stage: back }).open) state.stage = back;
  }
  if (state.stage === 'showdown') state.showdownRound = Math.min(saved.showdownRound, file.showdown.rounds.length - 1);
  return state;
}
