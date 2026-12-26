// Where the photographs hang on the map. Everything is in px and written to the board as CSS variables without a unit.

import { clamp } from '../../../lib/math.ts';

/** Proportions of a photograph: the landscape it was taken in, or cut down to a portrait. */
const WIDEST = 3 / 2, NARROWEST = 4 / 5;
/** However tight it is, none of them hangs quite in line. */
const OUT_OF_LINE = 4;
/** Rather a little less of the photographs than a sheet that has to be scrolled for the sake of one line. */
const SQUEEZED = 0.85;
/** On a sheet that has to be scrolled they may be smaller still, if that shows that there is another row. */
const SMALLEST = 0.7;

interface Room {
  width: number;
  /** Above the lower margin of the sheet. */
  height: number;
  /** The least there is between two photographs. */
  gap: number;
  /** The height below which a photograph shows nothing. Rather than that, the sheet is scrolled. */
  least: number;
}

/** What the names take below the photographs, one by one, and at most from side to side. */
interface Names {
  below: number[];
  widest: number;
}

type NamesIn = (columns: number, column: number) => Names;

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

/**
 * Pins the photographs side by side so that they get as large as they can. What is left over goes between them. Where the
 * sheet has to be scrolled, half a photograph of the last row is in sight from the beginning.
 * @param namesIn what the names take in so many columns of this width
 */
export function layOut(count: number, { width, height, gap, least }: Room, namesIn: NamesIn) {
  const layoutWith = (columns: number) => {
    const column = (width + gap) / columns, { below, widest } = namesIn(columns, column);
    const rows = Array.from({ length: Math.ceil(count / columns) }, (_, i) => Math.max(...below.slice(i * columns, (i + 1) * columns)));
    const names = sum(rows), gaps = gap * (rows.length - 1), fitting = (height - names - gaps) / rows.length;
    const beginning = (height - names + rows[rows.length - 1] - gaps) / (rows.length - 0.5);
    const room = fitting > SQUEEZED * least ? fitting : clamp(beginning, SMALLEST * least, least);
    const wide = Math.min(column - gap, room * WIDEST), high = Math.min(room, wide / NARROWEST);
    const spare = height - names - rows.length * high;
    // Cut down to a portrait, a picture is as large but shows half of the place. What has to be scrolled to counts for less.
    const worth = wide * high * (wide / high) ** 0.25 * Math.min(1, height / (height - spare + gaps));
    return { columns, column, wide, high, widest, worth, down: Math.max(gap, spare / (rows.length + 1)) };
  };
  // Any narrower, and the shortest names would be broken.
  const narrowest = 1.1 * least, most = Math.max(1, Math.min(count, Math.floor((width + gap) / (narrowest + gap)) || 1));
  const best = Array.from({ length: most }, (_, i) => layoutWith(i + 1)).reduce((a, b) => (b.worth > a.worth ? b : a));

  const { columns, column, wide, high, widest, down } = best;
  const pitch = Math.min(column, Math.max(widest, wide + gap, wide + (width - columns * wide) / (columns + 1)));
  return {
    columns, pitch, wide, high, down,
    // How far one may hang off its place without getting in the way of another.
    sway: Math.max(0, Math.min(28, OUT_OF_LINE + (pitch - gap - Math.max(wide, widest)) / 3)),
    drop: Math.min(34, OUT_OF_LINE + (down - gap) / 3),
  };
}

/** Between two names, and 1 px more for what `offsetWidth` rounds off. */
const AIR = 9;

const px = (element: Element, name: string): number => parseFloat(getComputedStyle(element).getPropertyValue(name));

/** Arranges the photographs on a board in the room its sheet has below the head. */
export function arrange(board: HTMLElement): void {
  const page = board.parentElement!, places = [...board.children].map(place => place.firstElementChild as HTMLElement);
  const write = (values: { columns: number; pitch: number }) => {
    for (const [name, value] of Object.entries(values)) board.style.setProperty(`--${name}`, String(value));
    board.lastElementChild?.toggleAttribute('data-alone', values.columns > 1 && places.length % values.columns === 1);
  };
  const room = {
    width: page.clientWidth - px(page, 'padding-left') - px(page, 'padding-right'),
    height: page.clientHeight - (board.offsetTop - page.offsetTop) - px(page, 'padding-bottom') - OUT_OF_LINE,
    gap: px(board, '--gap'), least: px(board, '--least'),
  };
  write(layOut(places.length, room, (columns, pitch) => {
    write({ columns, pitch });
    const parts = places.map(place => [place.firstElementChild, place.lastElementChild] as [HTMLElement, HTMLElement]);
    const besideOthers = parts.filter((_, i) => !board.children[i].hasAttribute('data-alone'));
    return { below: places.map((place, i) => place.offsetHeight - parts[i][0].offsetHeight), widest: Math.max(...besideOthers.map(([, name]) => name.offsetWidth)) + AIR };
  }));
}
