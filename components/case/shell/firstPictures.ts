import type { Place } from '@/lib/client/nav';
import type { CaseView, Id, ImageAsset } from '@/types/case';

/** Fewer than are held at once, or the first of them would have been given up again. */
const MOST = 8;

const small = (asset: ImageAsset | undefined) => asset?.sm ?? asset?.src;
const isThere = (src: string | undefined): src is string => Boolean(src);

/** What the board is made of. Only the stylesheet names it, so nobody would ask for it before the board is on the screen. */
export const boardPicture = ({ case: { theme } }: CaseView): string => `/ui/${theme}/board.webp`;

/** What a screen opens with, as the files <Art>, <Sprite> and <Photo> are going to ask for. */
export function firstPictures(view: CaseView, { screen, params }: Pick<Place, 'screen' | 'params'>): string[] {
  const { assets, case: { assistant }, evidence, scenes, suspects, stage } = view;
  if (!assets) return [];
  const faceOf = (id: Id) => assets.sprites[id]?.neutral;
  const homeOf = (id: Id) => assets.scenes[suspects.find(person => person.id === id)?.homeSceneId ?? ''];

  const pictures = (): (string | undefined)[] => {
    switch (stage) {
      case 'prologue':
      case 'interlude':
        return (view.cutscene?.beats ?? []).map(beat => backdropOf(view, beat.backdrop)?.src).filter(Boolean).slice(0, 1);
      case 'showdown':
        return view.showdown ? [faceOf(view.showdown.opponentId)?.src, homeOf(view.showdown.opponentId)?.blur] : [];
      case 'epilogue':
        return view.epilogue ? [assets.endings[view.epilogue.ending]?.src] : [];
      case 'briefing':
      case 'accusation':
        return [assets.keyart.src];
    }
    switch (screen) {
      case 'scene': return [params.id && assets.scenes[params.id]?.src];
      case 'person': return params.id ? [faceOf(params.id)?.src, homeOf(params.id)?.blur] : [];
      case 'map': return [assets.keyart.src, ...scenes.filter(({ locked }) => !locked).map(({ id }) => small(assets.scenes[id]))];
      case 'talk': return suspects.map(({ id }) => small(faceOf(id)));
      case 'help': return [assets.keyart.blur, faceOf(assistant.id)?.src];
      case 'board': return [boardPicture(view), ...evidence.map(({ id }) => small(assets.evidence[id]))];
      default: return [assets.keyart.src, ...evidence.map(({ id }) => small(assets.evidence[id]))];
    }
  };
  return pictures().filter(isThere).slice(0, MOST);
}

/** On the map also the portraits of everybody who can be met. */
export function facesOnMap({ assets, scenes, stage, suspects }: CaseView, { screen }: Pick<Place, 'screen'>): string[] {
  if (screen !== 'map' || (stage !== 'act1' && stage !== 'act2')) return [];
  const open = new Set(scenes.filter(({ locked }) => !locked).map(({ id }) => id));
  return suspects.filter(({ homeSceneId }) => open.has(homeSceneId)).map(({ id }) => small(assets?.sprites[id]?.neutral)).filter(isThere);
}

/** The picture behind a sentence of a cutscene. undefined: the one before stays. null: black. */
export function backdropOf({ assets }: CaseView, backdrop: string | undefined): ImageAsset | null | undefined {
  if (!backdrop) return undefined;
  if (backdrop === 'keyart') return assets?.keyart ?? null;
  if (backdrop === 'interlude') return assets?.interlude ?? null;
  return assets?.scenes[backdrop] ?? null;
}
