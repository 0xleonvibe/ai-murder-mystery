import { spriteFor } from '@/components/kit';
import type { CaseView, ThemeKey } from '@/types/case';

import type { Scenery } from './Backdrop';
import { roleOf } from './roles';

export const CHAPTERS = [
  { id: 'ending', label: '结局' },
  { id: 'truth', label: '真相' },
  { id: 'replay', label: '回放' },
  { id: 'fates', label: '后来' },
  { id: 'score', label: '评分' },
] as const;
export type ChapterId = (typeof CHAPTERS)[number]['id'];

/** More people than this do not fit next to each other on a phone. */
const MOST = 4;

/** What is to be seen beside a page. `entry` is the one of the replay, `person` the one of the fates. */
export function sceneryOf(view: CaseView, chapter: ChapterId, entry: number, person: number): Scenery {
  const { assets, epilogue, scenes } = view;
  const truth = epilogue?.truth;
  const ending = epilogue && assets?.endings[epilogue.ending];
  if (truth && chapter === 'truth') {
    const culprit = roleOf(view, truth.culpritId);
    return { art: culprit?.place, blur: true, people: culprit && [{ role: culprit, emotion: 'broken' }] };
  }
  if (truth && chapter === 'replay') {
    const { sceneId = '', characterIds = [] } = truth.replay[Math.max(0, entry)] ?? {};
    const people = characterIds.slice(0, MOST).map(id => roleOf(view, id)).filter(role => role !== undefined);
    return {
      art: assets?.scenes[sceneId] ?? assets?.keyart,
      dim: 0.16,
      people: people.map(role => ({ role, emotion: role.id === truth.culpritId ? 'guarded' : 'neutral' })),
      event: { place: scenes.find(({ id }) => id === sceneId)?.name },
    };
  }
  if (truth && chapter === 'fates') {
    const role = roleOf(view, truth.epilogues[person]?.characterId ?? '');
    if (role?.portrait) return { art: role.portrait, portrait: true };
    return { art: role?.place, blur: true, people: role && [{ role, emotion: role.id === truth.culpritId ? 'sorrow' : 'neutral' }] };
  }
  return { art: ending ?? assets?.keyart, dim: chapter === 'score' ? 0.42 : undefined };
}

/** The files it is made of, to have them ready. */
export function filesOf(theme: ThemeKey, { art, blur, people = [] }: Scenery): string[] {
  return [blur ? (art?.blur ?? art?.src) : art?.src, ...people.map(({ role, emotion }) => spriteFor(theme, role.sprites, emotion).src)].filter(file => file !== undefined);
}
