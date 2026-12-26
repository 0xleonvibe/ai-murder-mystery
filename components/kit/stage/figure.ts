import brand from '@/data/assets/brand.json';
import type { Emotion, ImageAsset, ThemeKey } from '@/types/case';

/** `CaseAssets.sprites[id]`. */
export type SpriteSet = Partial<Record<Emotion, ImageAsset>>;

/** Somebody in the dark, dressed for the case: stands in for a character without art, or whose picture is not to be had. */
export const strangerOf = (theme: ThemeKey): ImageAsset => brand.stranger[theme];

/** The picture for an emotion, or the closest there is. */
export function spriteFor(theme: ThemeKey, sprites: SpriteSet | undefined, emotion: Emotion = 'neutral'): ImageAsset {
  return sprites?.[emotion] ?? sprites?.neutral ?? strangerOf(theme);
}

/** Where the face is in the picture, 0–1 from the top. */
export const faceOf = ({ faceY = 15.5 }: ImageAsset) => faceY / 100;

/** A picture is looked at through a grid of this many fields. */
const COLUMNS = 96, ROWS = 144;
/** For each picture, row by row: 1 where the figure is, 0 where the picture is empty. */
const outlines = new Map<string, Uint8Array>();

function outlineOf(picture: HTMLImageElement): Uint8Array {
  const known = outlines.get(picture.src);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS;
  canvas.height = ROWS;
  const outline = new Uint8Array(COLUMNS * ROWS);
  try {
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(picture, 0, 0, COLUMNS, ROWS);
    const { data } = context.getImageData(0, 0, COLUMNS, ROWS);
    for (let i = 0; i < outline.length; i++) outline[i] = Number(data[i * 4 + 3] > 128);
  } catch {
    // Some browsers will not read back a vector picture.
  }
  outlines.set(picture.src, outline);
  return outline;
}

/** Horizontal centre of the head, 0–1: the middle between its outlines at the height of the face. */
export function headCentre(picture: HTMLImageElement, face: number): number {
  const outline = outlineOf(picture);
  const from = Math.round((face - 0.03) * ROWS), to = Math.round((face + 0.03) * ROWS);
  let left = COLUMNS, right = 0;
  for (let i = from * COLUMNS; i < to * COLUMNS; i++) {
    if (!outline[i]) continue;
    left = Math.min(left, i % COLUMNS);
    right = Math.max(right, (i % COLUMNS) + 1);
  }
  // Placeholders are drawn in the middle.
  return right ? (left + right) / 2 / COLUMNS : 0.5;
}

/**
 * Whether the figure itself is at this point of the window, and not only the empty part of its picture. For a group in
 * which one stands in front of the other: ask from the front to the back. `figure` is a <Sprite> or whatever holds one.
 */
export function isFigureAt(figure: Element, x: number, y: number): boolean {
  const picture = [...figure.querySelectorAll<HTMLImageElement>('.sprite-layer > img')].findLast(({ complete, naturalWidth }) => complete && naturalWidth);
  if (!picture) return false;
  const { left, top, width, height } = picture.getBoundingClientRect();
  const column = Math.floor(((x - left) / width) * COLUMNS), row = Math.floor(((y - top) / height) * ROWS);
  return column >= 0 && column < COLUMNS && row >= 0 && row < ROWS && Boolean(outlineOf(picture)[row * COLUMNS + column]);
}
