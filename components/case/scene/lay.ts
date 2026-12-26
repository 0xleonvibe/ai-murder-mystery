// Where a note is laid: next to the thing it tells about, and not on the ring round it if there is any way.

import type { Layout } from '@/components/kit';
import { clamp } from '@/lib/math';

import { around, closest, shared, type Box } from './box';
import type { Surroundings } from './useBeside';

/** The comfortable width first. A narrower chit may find a way past the thing, a wider one is not as high. */
const WIDTHS_PX: Record<Layout, readonly number[]> = { wide: [340, 280], tall: [340, 280], short: [420, 280, 560] };
/** Half of the ring that a spot is marked with. */
const RING_PX = 48;
const GAP_PX = 14;
/** What it costs to hide the ring, or words, compared with another part of the thing. */
const RING_COST = 100, WORDS_COST = 10;

const raised = (box: Box, by: number): Box => ({ ...box, top: box.top - by, bottom: box.bottom - by });

/** Lays the note where it hides the least. On a small phone, a long one may push the picture up a little. */
export function lay(note: HTMLElement, { thing, free, layout, camera }: Surroundings): void {
  // As far as the end of the picture is still behind the navigation.
  const spare = layout === 'tall' ? camera.offsetHeight - free.bottom : 0;
  const { x, y } = thing, ring = around(thing, RING_PX), mostHeight = free.bottom - free.top;
  note.style.maxHeight = '';

  const places = WIDTHS_PX[layout].flatMap(comfortable => {
    const maxWidth = Math.min(comfortable, free.right - free.left);
    note.style.maxWidth = `${maxWidth}px`;
    const { offsetWidth: width, offsetHeight: whole } = note, height = Math.min(whole, mostHeight);
    const next = ({ left, top, right, bottom }: Box) => {
      const beside = [[right + GAP_PX, y - height * 0.4], [left - GAP_PX - width, y - height * 0.4]];
      const stacked = [[x - width * 0.4, bottom + GAP_PX], [x - width * 0.4, top - GAP_PX - height]];
      return layout === 'tall' ? [...stacked, ...beside] : [...beside, ...stacked];
    };
    return [...next(thing), ...next(ring)].flatMap(([atX, atY]) => {
      const left = clamp(atX, free.left, free.right - width), top = clamp(atY, free.top, free.bottom - height);
      const box = { left, top, right: left + width, bottom: top + height };
      return [0, clamp(ring.bottom + GAP_PX - top, 0, spare)].map(up => ({
        left, top, maxWidth, up,
        cost: shared(box, raised(thing, up)) + RING_COST * shared(box, raised(ring, up)) + WORDS_COST * width * (whole - height),
      }));
    });
  });
  const { left, top, maxWidth, up } = closest(places, ({ cost }) => cost)!;
  Object.assign(note.style, { left: `${left}px`, top: `${top}px`, maxWidth: `${maxWidth}px`, maxHeight: `${mostHeight}px` });
  camera.style.translate = up ? `0 ${-up}px` : '';
}
