import type { StampKind } from '@/components/kit';
import BRAND from '@/data/assets/brand.json';
import { loadBitmap } from '@/lib/client/bitmap';
import { loadFont } from '@/lib/client/fonts';
import { clamp } from '@/lib/math';
import type { ImageAsset, ThemeKey } from '@/types/case';

export interface CardFacts {
  theme: ThemeKey;
  title: string;
  art?: ImageAsset;
  stamps: StampKind[];
  /** What is filled in on the band: printed word, answer. */
  rows: [string, string][];
  /** The last line on it. */
  oath: string;
}

const CARD_W = 1080, CARD_H = 1440;
const FORE_EDGE = 26, SPINE = 76, BAND = { top: 905, bottom: 1356 };
const INK = '#2a1a10', PRINT = '#87281a';
/** The typeface of the page. A canvas has to be told its name. */
const face = (): string => getComputedStyle(document.body).fontFamily;

type Pen = CanvasRenderingContext2D;
/** null: it could not be had, and the card goes without it. */
type Picture = ImageBitmap | null;

/**
 * The closed file as a picture to send to friends: the painting on the cover, the title, and a paper band with the
 * stamps and what the detectives have to show for it. Nothing on it gives the solution away.
 */
export async function drawCard({ theme, title, art, stamps, rows, oath }: CardFacts): Promise<HTMLCanvasElement> {
  const pictures = await Promise.all([
    BRAND.logo.h.src, art?.src, ...['cover', 'paper'].map(name => `/ui/${theme}/${name}.webp`), '/ui/ink.webp', '/ui/pages.webp',
    ...['thread-y', 'thread-wrap', ...stamps.map(kind => `stamp-${kind}`)].map(name => `/ui/${theme}/${name}.webp`),
  ].map(src => (src ? loadBitmap(src) : null)));
  const [logo, painting, cloth, paper, ink, pages, thread, wrap, ...seals] = pictures;
  await loadFont(title + rows.flat().join('') + oath);

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('no canvas');
  pen.textBaseline = 'alphabetic';

  drawCover(pen, { cloth, painting, pages, thread, wrap, focusX: art?.focusX });
  if (logo) pen.drawImage(logo, 62, 58, 500, 500 * logo.height / logo.width);
  drawTitle(pen, title, paper, ink);
  drawBand(pen, { paper, ink, seals, rows, oath });
  // Some twenty megabytes: not left to the garbage collector.
  for (const picture of pictures) picture?.close();
  return canvas;
}

interface CoverPictures {
  cloth: Picture;
  painting: Picture;
  pages: Picture;
  thread: Picture;
  wrap: Picture;
  focusX?: number;
}

function drawCover(pen: Pen, { cloth, painting, pages, thread, wrap, focusX = 50 }: CoverPictures): void {
  fill(pen, cloth, '#23334e', 0, 0, CARD_W, CARD_H);
  const width = CARD_W - FORE_EDGE - SPINE;
  if (painting) {
    const scale = Math.max(width / painting.width, CARD_H / painting.height);
    const w = width / scale, h = CARD_H / scale;
    const left = clamp(painting.width * focusX / 100 - w / 2, 0, painting.width - w);
    pen.drawImage(painting, left, (painting.height - h) / 2, w, h, FORE_EDGE, 0, width, CARD_H);
  }
  shade(pen, FORE_EDGE, 0, width, 340, 'rgb(8 6 6 / .82)', 'rgb(8 6 6 / 0)');
  shade(pen, FORE_EDGE, 640, width, CARD_H - 640, 'rgb(8 6 6 / 0)', 'rgb(8 6 6 / .8)');
  shade(pen, FORE_EDGE, 0, 60, CARD_H, 'rgb(8 6 6 / .55)', 'rgb(8 6 6 / 0)', true);
  shade(pen, CARD_W - SPINE - 60, 0, 60, CARD_H, 'rgb(8 6 6 / 0)', 'rgb(8 6 6 / .6)', true);

  fill(pen, pages, '#9c927b', 0, 0, FORE_EDGE - 2, CARD_H);
  shade(pen, 0, 0, FORE_EDGE, CARD_H, 'rgb(24 14 6 / .75)', 'rgb(20 10 4 / .3)', true);
  const spine = CARD_W - SPINE;
  shade(pen, spine, 0, SPINE, CARD_H, 'rgb(4 5 8 / .6)', 'rgb(2 3 5 / .7)', true);
  if (thread) for (let y = 0; y < CARD_H; y += thread.height) pen.drawImage(thread, spine + 6, y, 24, thread.height);
  if (wrap) for (const at of [0.09, 0.36, 0.64, 0.91]) pen.drawImage(wrap, spine + 2, CARD_H * at - 16, SPINE, 34);
}

/** 题签: from top to bottom, pasted next to the spine. A colon is not printed, it begins the next column, as on a <Slip>. */
function drawTitle(pen: Pen, title: string, paper: Picture, ink: Picture): void {
  const columns = title.split('：').flatMap(part => inColumns([...part]));
  const rows = Math.max(...columns.map(({ length }) => length)), size = Math.min(86, 600 / rows);
  const w = columns.length * size * 1.2 + 74, h = rows * size * 1.08 + 104;
  const x = CARD_W - SPINE - 44 - w, y = -14;
  sheet(pen, paper, deckled(x, y, w, h, 7));
  pen.strokeStyle = INK;
  pen.lineWidth = 5;
  pen.strokeRect(x + 20, y + 30, w - 40, h - 50);
  pen.lineWidth = 2;
  pen.strokeRect(x + 28, y + 38, w - 56, h - 66);
  pen.fillStyle = ink ? (pen.createPattern(ink, 'repeat') ?? INK) : INK;
  pen.font = `900 ${size}px ${face()}`;
  pen.textAlign = 'center';
  columns.forEach((letters, column) => letters.forEach((letter, row) => {
    pen.fillText(letter, x + w - 37 - size * 1.2 * (column + 0.5), y + 58 + size * (row * 1.08 + 0.86));
  }));
}

/** One column, or two when it would be longer than nine letters. */
function inColumns(letters: string[]): string[][] {
  const half = Math.ceil(letters.length / 2);
  return letters.length > 9 ? [letters.slice(0, half), letters.slice(half)] : [letters];
}

interface BandContents extends Pick<CardFacts, 'rows' | 'oath'> {
  paper: Picture;
  ink: Picture;
  seals: Picture[];
}

/** The band round the closed volume. */
function drawBand(pen: Pen, { paper, ink, seals, rows, oath }: BandContents): void {
  const { top, bottom } = BAND, left = 78;
  sheet(pen, paper, deckled(-20, top, CARD_W + 40, bottom - top, 5));
  pen.fillStyle = PRINT;
  pen.fillRect(left - 14, top + 32, CARD_W - 2 * left + 28, 5);
  pen.fillRect(left - 14, top + 41, CARD_W - 2 * left + 28, 2);

  pen.textAlign = 'left';
  rows.forEach(([label, answer], i) => {
    const y = top + 122 + i * 82;
    pen.fillStyle = PRINT;
    pen.font = `800 32px ${face()}`;
    pen.fillText(label, left, y);
    pen.fillStyle = INK;
    pen.font = `800 ${fitted(pen, answer, 46, 500)}px ${face()}`;
    pen.fillText(answer, left + 98, y + 3);
    pen.fillStyle = 'rgb(74 50 30 / .3)';
    pen.fillRect(left, y + 24, 610, 2);
  });
  pen.fillStyle = ink ? (pen.createPattern(ink, 'repeat') ?? INK) : INK;
  pen.font = `900 44px ${face()}`;
  pen.fillText(oath, left - 2, bottom - 52);

  pen.globalCompositeOperation = 'multiply';
  const places = seals.length > 1 ? [{ x: 742, y: top + 66, size: 176, turn: -7 }, { x: 772, y: top + 212, size: 206, turn: 6 }] : [{ x: 716, y: top + 104, size: 232, turn: -7 }];
  seals.forEach((seal, i) => {
    if (!seal || !places[i]) return;
    const { x, y, size, turn } = places[i], side = Math.sqrt(seal.width / seal.height);
    pen.save();
    pen.translate(x + size / 2, y + size / 2);
    pen.rotate(turn * Math.PI / 180);
    pen.drawImage(seal, -size * side / 2, -size / side / 2, size * side, size / side);
    pen.restore();
  });
  pen.globalCompositeOperation = 'source-over';
}

// ───────────────────────── materials ─────────────────────────

function fill(pen: Pen, texture: Picture, plain: string, x: number, y: number, w: number, h: number): void {
  pen.fillStyle = plain;
  pen.fillRect(x, y, w, h);
  const pattern = texture && pen.createPattern(texture, 'repeat');
  if (!pattern) return;
  pen.fillStyle = pattern;
  pen.fillRect(x, y, w, h);
}

function shade(pen: Pen, x: number, y: number, w: number, h: number, from: string, to: string, sideways = false): void {
  const gradient = pen.createLinearGradient(x, y, sideways ? x + w : x, sideways ? y : y + h);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  pen.fillStyle = gradient;
  pen.fillRect(x, y, w, h);
}

/** A piece of paper in the lamplight, with its shadow. */
function sheet(pen: Pen, paper: Picture, outline: Path2D): void {
  pen.save();
  pen.shadowColor = 'rgb(0 0 0 / .72)';
  pen.shadowBlur = 34;
  pen.shadowOffsetY = 14;
  pen.fillStyle = '#e5dbc6';
  pen.fill(outline);
  pen.restore();
  pen.save();
  pen.clip(outline);
  const pattern = paper && pen.createPattern(paper, 'repeat');
  if (pattern) {
    pen.fillStyle = pattern;
    pen.fillRect(-40, -40, CARD_W + 80, CARD_H + 80);
  }
  const light = pen.createLinearGradient(0, 0, CARD_W, CARD_H);
  light.addColorStop(0.2, 'rgb(255 246 222 / .16)');
  light.addColorStop(1, 'rgb(66 38 16 / .26)');
  pen.fillStyle = light;
  pen.fillRect(-40, -40, CARD_W + 80, CARD_H + 80);
  pen.strokeStyle = 'rgb(108 74 38 / .4)';
  pen.lineWidth = 3;
  pen.stroke(outline);
  pen.restore();
}

/** A rectangle torn along a ruler: `depth` px in and out. The same one every time. */
function deckled(x: number, y: number, w: number, h: number, depth: number): Path2D {
  let seed = Math.round(w + h);
  const off = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * depth; };
  const path = new Path2D();
  const step = 26;
  path.moveTo(x + off(), y + off());
  for (let at = step; at < w; at += step) path.lineTo(x + at, y + off());
  for (let at = 0; at < h; at += step) path.lineTo(x + w + off(), y + at);
  for (let at = w; at > 0; at -= step) path.lineTo(x + at, y + h + off());
  for (let at = h; at > 0; at -= step) path.lineTo(x + off(), y + at);
  path.closePath();
  return path;
}

/** The size at which it fits into `room`. */
function fitted(pen: Pen, text: string, size: number, room: number): number {
  pen.font = `800 ${size}px ${face()}`;
  return Math.min(size, Math.floor(size * room / pen.measureText(text).width));
}
