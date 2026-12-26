// Every detective case the server knows, with its pictures and hotspot rectangles. SERVER-ONLY: holds the solutions.
// Everything is loaded with this module, so that the dev server starts over from the new data when a case is recompiled.

import type { CaseAssets, CaseFile, CaseScene, HotspotRect, Id } from '@/types/case';

import { miniAssets, miniCase, miniRects } from '../../tests/fixtures/mini-case.ts';
import { parseCase } from '../case-engine/schema.ts';
import { caseData } from './bundle.generated.ts';
import type { Voices } from './voices.ts';
import { wordless } from './wordless.ts';

export interface CaseBundle {
  file: CaseFile;
  /** Null while the case has no pictures yet. */
  assets: CaseAssets | null;
  /** Complete: hotspots that are not marked on the picture yet get a place of their own. */
  rects: Record<Id, HotspotRect>;
  /** Null while nobody has spoken the lines yet. */
  voices: Voices | null;
}

const overlap = (a: HotspotRect, b: HotspotRect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Boxes in rows and columns, listed column by column. They keep away from the edges, where the screen has its controls. */
function grid(columns: number): HotspotRect[] {
  const rows = columns - 2;
  const [stepX, stepY] = [90 / columns, 60 / rows];
  return Array.from({ length: columns * rows }, (_, i) => ({
    x: 5 + Math.floor(i / rows) * stepX, y: 15 + (i % rows) * stepY, w: stepX * 0.8, h: stepY * 0.8,
  }));
}

/** Places for the hotspots of a scene that are not marked on the picture, evenly spread over what is still free. */
function sparePlaces(scene: CaseScene, marked: Record<Id, HotspotRect>): [Id, HotspotRect][] {
  const taken = scene.hotspots.flatMap(hotspot => marked[hotspot.id] ?? []);
  const unmarked = scene.hotspots.filter(hotspot => !marked[hotspot.id]);
  const grids = [5, 6, 7, 8, 9, 10].map(columns => grid(columns).filter(cell => !taken.some(rect => overlap(cell, rect))));
  // Marks that leave no room are a mistake in the picture data. Even then every hotspot has to be somewhere.
  const free = grids.find(cells => cells.length >= unmarked.length) ?? grid(5);
  return unmarked.map((hotspot, i) => [hotspot.id, free[Math.floor((i + 0.5) * free.length / unmarked.length)]]);
}

type CaseData = (typeof caseData)[number];

function load({ id, file: raw, assets, rects, voices }: CaseData): CaseBundle {
  const { file, issues } = parseCase(raw);
  // Codes and field paths only: this text ends up in logs and on the error page of the dev server.
  if (!file) throw new Error(`Case ${id} is broken: ${issues.map(issue => `${issue.code} ${issue.at}`).join(', ')}`);
  const pictures = assets as CaseAssets | null;
  const marked = (rects ?? {}) as Record<Id, HotspotRect>;
  return {
    file,
    // The picture pipeline writes its list before it is complete, and every screen relies on the key art.
    assets: pictures?.keyart ? pictures : null,
    rects: { ...marked, ...Object.fromEntries(file.scenes.flatMap(scene => sparePlaces(scene, marked))) },
    voices: voices as Voices | null,
  };
}

/** In the order of the home screen: the tutorial first, then by difficulty. */
export function loadCases(data: CaseData[]): CaseBundle[] {
  return data.map(load).sort(({ file: a }, { file: b }) =>
    Number(b.theme === 'tutorial') - Number(a.theme === 'tutorial') || a.difficulty - b.difficulty || (a.id < b.id ? -1 : 1));
}

const fixture: CaseData = { id: miniCase.id, file: miniCase, assets: miniAssets, rects: miniRects, voices: null };
const withFixture = process.env.NODE_ENV !== 'production' || Boolean(process.env.MM_FIXTURE_CASE);
const real = process.env.MM_WORDLESS ? caseData.map((data, i) => ({ ...data, file: wordless(data.file, i), voices: null })) : caseData;
const bundles = loadCases(withFixture ? [fixture, ...real] : real);

export function getCase(id: string): CaseBundle | undefined {
  return bundles.find(bundle => bundle.file.id === id);
}

export function listCases(): CaseBundle[] {
  return bundles;
}
