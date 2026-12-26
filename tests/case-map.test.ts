// How the photographs are pinned to the map (components/case/map/pinboard.ts): in every case and in every size either all of
// them are on the sheet, or enough of the last row that nobody takes the page for the whole. Prints ids and numbers only.

import { layOut } from '../components/case/map/pinboard.ts';
import { listCases } from '../lib/cases/registry.ts';
import { check, finish } from './support/check.ts';

/** What the sheet leaves for the photographs while the red bar stands below it, measured in the browser. */
const TABLETS = { '1180x820': [1014, 549], '820x1180': [722, 849], '1024x665': [858, 394] };
const PHONES = {
  '500x700': [446, 381], '412x915': [358, 596], '412x780': [358, 461], '390x664': [336, 345], '375x667': [321, 348], '360x640': [306, 321],
  '360x580': [306, 261], '915x412': [805, 222], '800x300': [690, 110],
};
/** The least that Place.css and map.css give a photograph and the gap beside it, and what a name takes. */
const KINDS = [
  { rooms: TABLETS, gap: 26, least: 126, letter: 21.2, margins: 41, line: 25, first: 32 },
  { rooms: PHONES, gap: 14, least: 78, letter: 18.02, margins: 19, line: 21, first: 21 },
];

/** In letters. Names are only divided between words. */
const LONGEST_WORD = 4;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

for (const { file } of listCases()) {
  const names = file.scenes.map(({ name }) => [...name].length);
  const wrong: string[] = [], broken: string[] = [], beside: string[] = [];
  for (const { rooms, gap, least, letter, margins, line, first } of KINDS) {
    for (const [size, [width, height]] of Object.entries(rooms)) {
      for (let count = 1; count <= names.length; count++) {
        const namesIn = (columns: number, column: number) => {
          const boxes = names.slice(0, count).map((letters, i) => {
            const isAlone = columns > 1 && i === count - 1 && count % columns === 1, most = isAlone ? columns * column - 8 : column - 8;
            const lines = Math.ceil((letters * letter) / (most - margins));
            return { isAlone, below: first + (lines - 1) * line, wide: lines > 1 ? most : letters * letter + margins };
          });
          return { below: boxes.map(({ below }) => below), widest: Math.max(...boxes.filter(({ isAlone }) => !isAlone).map(({ wide }) => wide)) + 9 };
        };
        const { columns, pitch, wide, high, down } = layOut(count, { width, height, gap, least }, namesIn), name = `${count} at ${size}`;
        const { below } = namesIn(columns, pitch), rows = Math.ceil(count / columns);
        const above = Array.from({ length: rows - 1 }, (_, row) => Math.max(...below.slice(row * columns, (row + 1) * columns)));
        const top = sum(above) + (rows - 1) * (high + down), end = top + high + Math.max(...below.slice((rows - 1) * columns));
        if (end > height + 1 && top + high / 2 > height) wrong.push(name);
        if (LONGEST_WORD * letter + margins > pitch - 8) broken.push(name);
        if (columns * pitch > width + gap + 1 || wide > pitch) beside.push(name);
      }
    }
  }
  check(`${file.id}: half a photograph of the last row is in sight`, wrong.length === 0, wrong.join(', '));
  check(`${file.id}: no name is broken within a word`, broken.length === 0, broken.join(', '));
  check(`${file.id}: nothing sticks out at the side`, beside.length === 0, beside.join(', '));
}

const few = layOut(1, { width: 306, height: 321, gap: 14, least: 78 }, () => ({ below: [21], widest: 100 }));
check('a single place gets a single large photograph', few.columns === 1 && few.high > 180);

finish();
