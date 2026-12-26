// Shared rule helpers: the reducer, the projection and the solver must agree on what is available, so all three
// ask this module. Pure, no I/O. Rule numbers refer to docs/design/GDD.md.

import type {
  Act, CaseCharacter, CaseFile, CaseScene, Condition, Contradiction, Deduction, Evidence, ExaminePoint, Gains, Hotspot,
  Id, Statement, Topic, TriedPair,
} from '@/types/case';

export type Has = (id: Id) => boolean;

/** Marks a scene handed out through `gives.scenes`. `sc_*` itself means "visited". */
export const openToken = (sceneId: Id): Id => `open:${sceneId}`;

export interface CaseIndex {
  file: CaseFile;
  characters: Map<Id, CaseCharacter>;
  scenes: Map<Id, CaseScene>;
  hotspots: Map<Id, { hotspot: Hotspot; scene: CaseScene }>;
  evidence: Map<Id, Evidence>;
  points: Map<Id, { point: ExaminePoint; evidence: Evidence }>;
  statements: Map<Id, Statement>;
  topics: Map<Id, Topic>;
  contradictions: Map<Id, Contradiction>;
  deductions: Map<Id, Deduction>;
  /** fact id → the deduction that proves it */
  facts: Map<Id, Deduction>;
  /** Scenes that something hands out: locked until then, even without an `unlock` condition. */
  givenScenes: Set<Id>;
}

/** Every `gives` block of the case. */
export function allGains(file: CaseFile): Gains[] {
  return [
    ...file.scenes.flatMap(scene => scene.hotspots.map(hotspot => hotspot.gives)),
    ...file.evidence.flatMap(item => (item.examine ?? []).map(point => point.gives)),
    ...file.topics.map(topic => topic.gives), ...file.reactions.map(reaction => reaction.gives), ...file.contradictions.map(item => item.gives),
    file.prologue.gives, file.interlude?.gives,
  ].filter(gains => gains !== undefined);
}

const cache = new WeakMap<CaseFile, CaseIndex>();
const byId = <T extends { id: Id }>(items: T[]): Map<Id, T> => new Map(items.map(item => [item.id, item]));

export function indexCase(file: CaseFile): CaseIndex {
  const hit = cache.get(file);
  if (hit) return hit;
  const index: CaseIndex = {
    file,
    characters: byId(file.characters),
    scenes: byId(file.scenes),
    hotspots: new Map(file.scenes.flatMap(scene => scene.hotspots.map(hotspot => [hotspot.id, { hotspot, scene }] as const))),
    evidence: byId(file.evidence),
    points: new Map(file.evidence.flatMap(evidence => (evidence.examine ?? []).map(point => [point.id, { point, evidence }] as const))),
    statements: byId(file.statements),
    topics: byId(file.topics),
    contradictions: byId(file.contradictions),
    deductions: byId(file.deductions),
    facts: new Map(file.deductions.map(deduction => [deduction.fact.id, deduction])),
    givenScenes: new Set(allGains(file).flatMap(gains => gains.scenes ?? [])),
  };
  cache.set(file, index);
  return index;
}

/** How a played reaction is remembered in `state.tried`: reactions have no id of their own. */
export const reactionKey = (position: number): string => `show:${position}`;

/** How a card that was held against a statement in vain is remembered there. */
export const pairKey = ({ statementId, cardId, near }: TriedPair): string => `${near ? 'near:' : ''}${statementId}+${cardId}`;

/** …and an explanation that was not the right one. */
export const optionKey = (deductionId: Id, optionId: string): string => `${deductionId}:${optionId}`;

/** …and somebody who was accused and had not done it. */
export const accusationKey = (characterId: Id): string => `accuse:${characterId}`;

export function triedPairs(tried: string[]): TriedPair[] {
  return tried.flatMap(key => {
    const [, near, statementId, cardId] = /^(near:)?(st_\w+)\+(\w+)$/.exec(key) ?? [];
    return statementId ? [{ statementId, cardId, ...(near ? { near: true as const } : {}) }] : [];
  });
}

/** Evidence, statements and facts are the cards a player can hold and play. */
export function isCard(index: CaseIndex, id: Id): boolean {
  return index.evidence.has(id) || index.statements.has(id) || index.facts.has(id);
}

/** R1. Every key that is present must hold. */
export function holds(condition: Condition | undefined, has: Has, act: Act): boolean {
  if (!condition) return true;
  if (condition.act !== undefined && act < condition.act) return false;
  if (condition.all && !condition.all.every(has)) return false;
  if (condition.any?.length && !condition.any.some(has)) return false;
  if (condition.none && condition.none.some(has)) return false;
  return true;
}

export function isAvailable(item: { act?: Act; requires?: Condition }, has: Has, act: Act): boolean {
  return act >= (item.act ?? 1) && holds(item.requires, has, act);
}

/** Closed for now. What `none` has closed is over instead: nothing that was found is ever lost again. */
export const isYetToCome = (item: { act?: Act; requires?: Condition }, has: Has, act: Act): boolean =>
  !isAvailable(item, has, act) && !item.requires?.none?.some(has);

/** R2. A scene appears on the map once its act has started… */
export const sceneListed = (scene: CaseScene, act: Act): boolean => act >= scene.act;

export const canBeLocked = (index: CaseIndex, scene: CaseScene): boolean => Boolean(scene.unlock) || index.givenScenes.has(scene.id);

/** …and can be entered when its lock is satisfied or it was handed out directly. */
export function sceneOpen(index: CaseIndex, scene: CaseScene, has: Has, act: Act): boolean {
  if (!sceneListed(scene, act)) return false;
  if (!canBeLocked(index, scene) || has(openToken(scene.id))) return true;
  return Boolean(scene.unlock) && holds(scene.unlock, has, act);
}

/** Ids a player receives from a `gives` block. */
export function gainIds(gains: Gains | undefined): Id[] {
  if (!gains) return [];
  return [...(gains.evidence ?? []), ...(gains.statements ?? []), ...(gains.scenes ?? []).map(openToken)];
}

/** R10. Order never matters; the sets must match exactly. */
export function matchesProof(deduction: Deduction, cardIds: Id[]): boolean {
  const chosen = new Set(cardIds);
  return deduction.proofs.some(proof => proof.length === chosen.size && proof.every(id => chosen.has(id)));
}

/** R10. How many of the chosen cards belong to the closest proof (for the "N of these fit" hint). */
export function closestProof(deduction: Deduction, cardIds: Id[]): number {
  const chosen = new Set(cardIds);
  return Math.max(0, ...deduction.proofs.map(proof => proof.filter(id => chosen.has(id)).length));
}
