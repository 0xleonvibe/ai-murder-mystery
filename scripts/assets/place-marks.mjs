// Does the light of every suspicious place stand on the thing that a touch there examines?
//
//   node scripts/assets/place-marks.mjs <caseId>
//
// locate-hotspots.mjs has put a box around each place, and its middle is where the game puts the mark (marksOf in
// components/case/scene/spots.ts). A place is often a whole table, and its middle need not be on the one thing on it that
// is found there. codex looks at every mark, next to the photo of what it leads to. Where one stands beside its thing, a
// better point goes into data/assets/<id>.rects.json as `mark`, and is looked at once more. Run it whenever the boxes or
// the pictures have changed. Prints ids and numbers only: the descriptions come from the case.

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import { marksOf, spotAt } from '../../components/case/scene/spots.ts';
import { miniCase } from '../../tests/fixtures/mini-case.ts';
import { ask, circle } from './look.mjs';
import { readBrief } from './store.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const caseId = process.argv[2];
if (!caseId) {
  console.error('usage: place-marks.mjs <caseId>');
  process.exit(2);
}
const WORK = path.join(ROOT, '.asset-runs/rects', caseId, 'marks');
const TARGET = path.join(ROOT, 'data/assets', `${caseId}.rects.json`);
/** As large as the picture is on a tablet: there a fingertip covers least of it. */
const PICTURE = { width: 1230, height: 820 };
const PHOTO = { width: 290, height: 250 };
const PHOTOS_IN_A_ROW = 4;
const ROUNDS = 3;

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const rects = read(TARGET), { scenes: pictures, evidence: photos } = read(path.join(ROOT, 'data/assets', `${caseId}.json`));
const { scenes } = caseId === miniCase.id ? miniCase : read(path.join(ROOT, 'data/cases', `${caseId}.json`));
/** What a player finds at each place. */
const finds = new Map(scenes.flatMap(({ hotspots }) => hotspots.map(({ id, gives }) => [id, (gives?.evidence ?? []).filter(item => photos[item])])));
const rooms = Object.entries(readBrief(caseId).scenes).map(([id, { objects }]) => ({ id, objects: objects.filter(object => rects[object.id]) }));
const spotsOf = room => room.objects.map(({ id }) => ({ id, label: '', rect: rects[id], done: false }));

const point = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 };
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['marks'],
  properties: {
    marks: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['id', 'verdict', 'better'],
        properties: { id: { type: 'string' }, verdict: { type: 'string', enum: ['on', 'beside'] }, better: point },
      },
    },
  },
};

/** The room with its circles, and below it the photos of what is found at them. */
async function draw(room, ids) {
  const marks = marksOf(spotsOf(room), PICTURE), file = path.join(WORK, `${room.id}.jpg`);
  const picture = sharp(path.join(ROOT, 'public', pictures[room.id].src)).resize({ ...PICTURE, fit: 'fill' });
  const view = await circle(picture, PICTURE, Object.fromEntries(ids.map(id => [id, marks.get(id)])), path.join(WORK, `${room.id}-circles.jpg`));
  const found = ids.flatMap(id => finds.get(id).map(item => ({ id, src: photos[item].src })));
  const below = await Promise.all(found.map(async ({ id, src }, i) => {
    const left = (i % PHOTOS_IN_A_ROW) * (PHOTO.width + 16) + 8, top = PICTURE.height + Math.floor(i / PHOTOS_IN_A_ROW) * (PHOTO.height + 44) + 8;
    const name = `<svg xmlns="http://www.w3.org/2000/svg" width="${PHOTO.width}" height="28"><rect width="100%" height="100%" fill="#ff2020"/><text x="8" y="21" font-size="19" font-weight="bold" font-family="Arial" fill="#fff">found at ${id}</text></svg>`;
    return [
      { input: Buffer.from(name), left, top },
      { input: await sharp(path.join(ROOT, 'public', src)).resize({ ...PHOTO, fit: 'contain', background: '#888' }).flatten({ background: '#888' }).toBuffer(), left, top: top + 28 },
    ];
  }));
  const height = PICTURE.height + Math.ceil(found.length / PHOTOS_IN_A_ROW) * (PHOTO.height + 44) + 8;
  await sharp({ create: { width: PICTURE.width, height, channels: 3, background: '#222' } })
    .composite([{ input: view, left: 0, top: 0 }, ...below.flat()]).jpeg({ quality: 90 }).toFile(file);
  return file;
}

fs.mkdirSync(WORK, { recursive: true });
const ids = rooms.flatMap(room => room.objects.map(({ id }) => id));
let open = ids;
for (let round = 1; round <= ROUNDS && open.length; round += 1) {
  const shown = rooms.filter(room => room.objects.some(({ id }) => open.includes(id)));
  const images = await Promise.all(shown.map(room => draw(room, room.objects.map(({ id }) => id).filter(id => open.includes(id)))));
  const { marks } = await ask(WORK, [
    `You check the marks of a detective game. In the attached pictures red circles with an id show where a player is told to touch. The pictures are rooms, in this order: ${shown.map(({ id }) => id).join(', ')}.`,
    'Below each room are photos of what the player finds at some of the circles, named after the circle. Under the pictures is what each id stands for.',
    'Look at every circle closely and judge: "on" if the point in its middle lies on the right thing, so that a player who touches there and is shown that thing finds it natural; otherwise "beside". The right thing is, where there is a photo: the very object of the photo, if it can be seen in the room, however small it is next to the rest of the place (a tool on a table, not the table or what lies beside it). The photo shows it larger, sometimes opened or from another side. Only if that object cannot be seen in the room, because it is inside or under something, the right thing is the described place itself, best where one would reach for it. Without a photo it is the described thing.',
    'better: the best point for such a mark, as [x, y] in percent of the room picture alone (without the photos below it): on the right thing, and not on one of the other things of the same room.',
    'Do not run commands and do not write files. Answer with one entry for every circle.',
    ...shown.map(({ id, objects }) => [
      id,
      ...objects.filter(object => open.includes(object.id)).map(({ id: at, look, where }) => `  circle ${at}: ${look} (${where})`),
      ...objects.filter(object => !open.includes(object.id)).map(({ id: at, look }) => `  also in this room, ${at}: ${look}`),
    ].join('\n')),
  ].join('\n'), images, SCHEMA);

  const beside = marks.filter(({ id, verdict }) => verdict === 'beside' && open.includes(id));
  console.log(`${caseId}, round ${round}: ${open.length} marks, ${beside.length} beside the thing`, beside.map(({ id }) => id).join(' '));
  open = [];
  for (const { id, better: [x, y] } of beside) {
    const { mark: old, ...box } = rects[id], room = rooms.find(({ objects }) => objects.some(object => object.id === id));
    const inside = x >= box.x && y >= box.y && x <= box.x + box.w && y <= box.y + box.h;
    if (!inside) {
      console.log(`  ${id}: ${Math.round(x)}/${Math.round(y)} is outside of its box ${[box.x, box.y, box.w, box.h].join('/')}`);
      continue;
    }
    rects[id] = { ...box, mark: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } };
    const found = spotAt(spotsOf(room), rects[id].mark, PICTURE)?.id;
    if (found === id) open.push(id);
    else {
      console.log(`  ${id}: a finger at ${Math.round(x)}/${Math.round(y)} finds ${found}`);
      rects[id] = old ? { ...box, mark: old } : box;
    }
  }
  fs.writeFileSync(TARGET, `${JSON.stringify(rects, null, 1)}\n`);
}
console.log(`${caseId}: ${ids.filter(id => rects[id].mark).length} of ${ids.length} have a mark of their own`);
