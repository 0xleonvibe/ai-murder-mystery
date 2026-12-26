// Where to go from somebody who has been asked everything. Pure functions, no React. They only name what the player can
// see anyway, and never say whether there is anything left to find out.

import type { CaseView, Id, SuspectView } from '@/types/case';

import { limitsOf } from './limits.ts';
import { pronoun } from './words.ts';

export type Way = { label: string } & ({ to: 'map' | 'board' } | { to: 'person' | 'scene'; id: Id });

export function adviceOn(view: CaseView, person: SuspectView): string {
  if (view.canAdvance) return '这一幕的线索够了，可以往下走了。';
  const them = pronoun(person), limits = limitsOf(view, person);
  if (limits.show) return '先找些东西，再回来问。';
  return `拿样东西给${them}看${limits.break ? '' : `，或者挑${them}说过的一句当面对质`}。`;
}

/** `unseen`: whoever has something new to say. The first one is what the screen puts forward. */
export function waysOn({ canAdvance, suspects, scenes }: CaseView, person: SuspectView, unseen: readonly Id[]): Way[] {
  const other = suspects.find(({ id, met, topics }) => id !== person.id && (!met || unseen.includes(id) || topics.some(({ done }) => !done)));
  const place = scenes.find(({ locked, exhausted }) => !locked && !exhausted);
  const ways: Way[] = [];
  if (canAdvance) ways.push({ to: 'map', label: '回地图，往下走' });
  if (other) ways.push({ to: 'person', id: other.id, label: `去问${other.name}` });
  if (place) ways.push({ to: 'scene', id: place.id, label: `去${place.name}` });
  return ways.length ? ways : [{ to: 'board', label: '去推理' }];
}
