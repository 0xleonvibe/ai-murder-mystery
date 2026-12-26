import type { SpriteSet } from '@/components/kit';
import type { CaseView, Id, ImageAsset } from '@/types/case';

/** Anybody the truth can be about: suspects, the assistant, and the victim. */
export interface Role {
  id: Id;
  name: string;
  title: string;
  sprites?: SpriteSet;
  /** The victim has no figure, only a portrait. */
  portrait?: ImageAsset;
  /** Where they are at home. */
  place?: ImageAsset;
}

export function roleOf({ assets, case: { assistant, victim }, suspects }: CaseView, id: Id): Role | undefined {
  const sprites = assets?.sprites[id];
  if (id === victim.id) return { id, name: victim.name, title: victim.title, portrait: assets?.victim, place: assets?.keyart };
  if (id === assistant.id) return { id, name: assistant.name, title: '你的助手', sprites, place: assets?.keyart };
  const suspect = suspects.find(person => person.id === id);
  return suspect && { id, name: suspect.name, title: suspect.title, sprites, place: assets?.scenes[suspect.homeSceneId] };
}
