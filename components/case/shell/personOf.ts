import type { SpriteSet } from '@/components/kit';
import type { CaseView, DialogueLine, ImageAsset } from '@/types/case';

export interface Person {
  name: string;
  /** Somebody of the case, who can be shown. Without pictures it is a figure in the dark. */
  figure?: { sprites?: SpriteSet };
  /** Where they are to be found. The assistant is always at the detective's side. */
  place?: ImageAsset;
}

/** Who is speaking. undefined: the narrator. */
export function personOf({ assets, case: { assistant }, suspects }: CaseView, id: DialogueLine['speaker']): Person | undefined {
  if (id === 'detective') return { name: '你' };
  const figure = { sprites: assets?.sprites[id] };
  if (id === assistant.id) return { name: assistant.name, figure };
  const suspect = suspects.find(person => person.id === id);
  return suspect && { name: suspect.name, figure, place: assets?.scenes[suspect.homeSceneId] };
}
