// Which pictures the client may know about. The full manifest would give away how much is still hidden, and what.

import type { CaseAssets, CaseFile, CaseState, Id, ImageAsset } from '@/types/case';

import { indexCase, sceneOpen } from './rules.ts';
import { actOf, cutscenesSoFar, hasIn } from './state.ts';

const only = <T>(all: Record<Id, T>, ids: Iterable<Id>): Record<Id, T> => Object.fromEntries([...ids].filter(id => all[id]).map(id => [id, all[id]]));

export function projectAssets(all: CaseAssets, file: CaseFile, state: CaseState): CaseAssets {
  if (state.truthRevealed) return all;
  const index = indexCase(file);
  const has = hasIn(state);
  const act = actOf(state, file);
  const played = cutscenesSoFar(file, state);
  const scenes = new Set(file.scenes.filter(scene => sceneOpen(index, scene, has, act)).map(scene => scene.id));
  for (const { scene } of played) for (const { backdrop } of scene.beats) if (backdrop) scenes.add(backdrop);
  const ending: ImageAsset | undefined = state.ending && all.endings[state.ending];
  return {
    caseId: all.caseId, keyart: all.keyart, ...(all.victim ? { victim: all.victim } : {}), sprites: all.sprites,
    ...(all.interlude && played.some(({ stage }) => stage === 'interlude') ? { interlude: all.interlude } : {}),
    scenes: only(all.scenes, scenes),
    evidence: only(all.evidence, state.unlocked),
    endings: state.ending && ending ? { [state.ending]: ending } : {},
  };
}
