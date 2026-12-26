import type { CaseView } from '@/types/case';

import { SECTIONS } from './sections';

const FURNITURE = `信誉进度设置${SECTIONS.map(({ label }) => label).join('')}`;

/** Every character a view can put on the screen, once. For the typeface, which comes in slices. */
export function wordsOf(view: CaseView): string {
  return [...new Set(FURNITURE + JSON.stringify(view))].join('');
}
