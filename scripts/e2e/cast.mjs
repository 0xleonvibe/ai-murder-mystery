// The group portrait of the classic mode: whoever is seen under the finger is the one who is meant, and no name lies on
// somebody else's face. Reads the figures out of their pictures and touches them for real, so it takes nobody's word for it.
//
//   node scripts/e2e/cast.mjs w17 [--cases storm-mansion,…] [--sizes ipad-h,…] [--engines chrome,webkit]
//
// Needs `node scripts/dev/serve.mjs w17 MM_WORDLESS=1 MM_TABLE_PACE=0`. The vote is tried in every size and in many places,
// the other screens, which show the same group, in two sizes and with two touches for each person.

import fs from 'node:fs';
import path from 'node:path';

import { toScenario } from '../../lib/case-engine/classic-adapter.ts';
import { wordless } from '../../lib/cases/wordless.ts';
import { SIZES, launch, open, settle } from '../dev/browser.mjs';
import { RemoteRoom, caseFile } from '../dev/room.ts';
import { isSlot } from '../dev/slots.mjs';

const [slot, ...rest] = process.argv.slice(2);
const option = (name, fallback) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : fallback).split(',');
if (!isSlot(slot)) {
  console.error('usage: cast.mjs wN [--cases storm-mansion,…] [--sizes ipad-h,…] [--engines chrome,webkit]');
  process.exit(2);
}
const sizes = option('--sizes', Object.keys(SIZES).join());
/** One of each kind: beside a page and above it. */
const FEW = ['ipad-tab', 'phone-v'].filter(size => sizes.includes(size));

const hashOf = page => page.evaluate(() => location.hash);
const textOf = (page, selector) => page.evaluate(query => document.querySelector(query)?.textContent ?? '', selector);
/** What each screen does with whoever was touched, and how often everybody is. */
const SCREENS = {
  VOTING: { touches: 6, sizes, picked: async (page, { name }) => await textOf(page, '.classic-vote-accused b') === name },
  LOBBY: { touches: 2, sizes: FEW, picked: async (page, { name }) => await textOf(page, '.classic-lobby-person b') === name },
  DISCUSSION_1: { touches: 2, sizes: FEW, leaves: true, picked: async (page, { id, isYou }) => (await hashOf(page)).includes(isYou ? 's=help' : `s=person&id=${id}`) },
  REVEAL: { touches: 2, sizes: FEW, leaves: true, picked: async (page, { id }) => (await hashOf(page)).includes(`s=scene&id=${id}`) },
};

let touches = 0, names = 0;
const wrong = [];
const report = (where, what) => { wrong.push(`${where}: ${what}`); console.log(`✗ ${where}: ${what}`); };

/**
 * Everybody in the picture, from the back to the front: where they can be touched, and where the face is in their picture,
 * as parts of it.
 */
function survey(faces) {
  const STEP = 8, EDGE = 6;
  const group = document.querySelector('.classic-cast');
  const figures = [...group.querySelectorAll('img')].map(img => {
    const { naturalWidth: w, naturalHeight: h } = img, canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(img, 0, 0);
    return { src: new URL(img.src).pathname, box: img.getBoundingClientRect(), w, h, data: context.getImageData(0, 0, w, h).data };
  });
  const isIn = ({ w, h, data }, u, v) => u >= 0 && v >= 0 && u < w && v < h && data[(v * w + u) * 4 + 3] > 128;
  const covers = (figure, x, y) => {
    const { box, w, h } = figure;
    return isIn(figure, Math.floor((x - box.x) / box.width * w), Math.floor((y - box.y) / box.height * h));
  };
  const topmost = (x, y) => figures.findLast(figure => covers(figure, x, y));
  /** The lowest part has gone into the dark. */
  const isLit = ({ box }, y) => y < box.y + box.height * .8;
  const isFree = (x, y) => { const at = document.elementFromPoint(x, y); return at !== null && group.contains(at) && !at.closest('.classic-cast-name'); };
  const spots = new Map(figures.map(figure => [figure, []]));
  const gaps = [];
  for (let y = STEP; y < innerHeight; y += STEP) {
    for (let x = STEP; x < innerWidth; x += STEP) {
      if (!isFree(x, y)) continue;
      const around = [[0, 0], [-EDGE, 0], [EDGE, 0], [0, -EDGE], [0, EDGE]].map(([dx, dy]) => topmost(x + dx, y + dy));
      if (around.some(figure => figure !== around[0])) continue;
      if (!around[0]) gaps.push([x, y]);
      else if (isLit(around[0], y)) spots.get(around[0]).push([x, y]);
    }
  }
  const people = figures.map(figure => {
    const { src, w, h } = figure, row = Math.round(faces[src] * h);
    const columns = Array.from({ length: w }, (_, u) => u).filter(u => isIn(figure, u, row));
    return { src, spots: spots.get(figure), face: { left: columns[0] / w, right: columns.at(-1) / w, top: faces[src] - .06, bottom: faces[src] + .06 } };
  });
  return { gaps, people };
}

/** So many of them, as far from each other as they can be. */
function spread(spots, count) {
  const far = (spot, chosen) => Math.min(...chosen.map(([x, y]) => Math.hypot(spot[0] - x, spot[1] - y)));
  const chosen = spots.slice(0, 1);
  while (chosen.length < Math.min(count, spots.length)) chosen.push(spots.reduce((best, spot) => (far(spot, chosen) > far(best, chosen) ? spot : best)));
  return chosen;
}

async function check(page, where, screen, people, faces) {
  const { touches: count, leaves, picked } = SCREENS[screen];
  const named = () => textOf(page, '.classic-vote-accused b, .classic-lobby-person b');
  const seesGroup = () => page.waitForFunction(() => document.querySelectorAll('.classic-cast').length === 1
    && [...document.querySelectorAll('.classic-cast img')].every(img => img.complete && img.naturalWidth));
  const arrive = async () => {
    await seesGroup();
    await settle(page, 350);
  };
  const look = async () => {
    const { gaps, people: seen } = await page.evaluate(survey, faces);
    return { gaps, seen: seen.map(({ src, ...rest }) => ({ person: people.find(({ pictures }) => pictures.includes(src)), src, ...rest })) };
  };

  await arrive();
  let { gaps, seen } = await look();
  if (!leaves) {
    // Between two of them it is one of them. After that the page is as long as it gets, and stays so.
    for (const spot of spread(gaps, 2)) {
      await page.touchscreen.tap(...spot);
      touches += 1;
      if (!await waitFor(named)) report(where, `nothing happens at ${spot}, between two of them`);
      await arrive();
    }
    ({ seen } = await look());
  }
  for (const { person, spots } of seen) if (!spots.length) report(where, `${person.id} cannot be touched anywhere`);
  // Everybody once, then everybody again: in the lobby a second touch puts the same person back.
  const rounds = seen.map(({ person, spots }) => ({ person, spots, chosen: spread(spots, count) }));
  for (let i = 0; i < count; i += 1) {
    for (const { person, spots, chosen } of rounds) {
      if (!chosen[i]) continue;
      // The name of somebody touched before may lie there by now, and means that one. Or the page below has grown over it.
      await settle(page, 60);
      const spot = await page.evaluate(all => all.find(([x, y]) => document.elementFromPoint(x, y).closest('.classic-cast, .classic-cast-name')?.matches('.classic-cast')), [chosen[i], ...spots]);
      await page.touchscreen.tap(...spot);
      touches += 1;
      if (!await waitFor(() => picked(page, person))) report(where, `touched ${person.id} at ${spot}, but it was ${await named() || await hashOf(page) || 'nobody'}`);
      if (leaves && await hashOf(page)) {
        await page.goBack();
        await seesGroup(); // the page that is leaving still lies on top, and must not take the next touch
      } else if (!i) await checkNames(page, where, seen);
    }
  }
}

/** The end is played once. A touch goes on from one light to the next. */
async function seeVerdict(page) {
  const next = page.locator('.classic-verdict .cinema-next');
  for (await next.waitFor(); await next.count(); await settle(page, 500)) await next.click({ force: true, timeout: 2000 }).catch(() => {});
}

async function waitFor(isTrue) {
  for (const end = Date.now() + 2500; Date.now() < end;) {
    if (await isTrue()) return true;
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  return false;
}

/** Every name that is to be seen, and what it lies on. */
async function checkNames(page, where, seen) {
  await settle(page, 60);
  const { slips, boxes, width, height } = await page.evaluate(() => {
    const boxOf = element => { const { left, top, right, bottom } = element.getBoundingClientRect(); return { left, top, right, bottom }; };
    return {
      slips: [...document.querySelectorAll('.classic-cast-name')].map(slip => ({ id: slip.dataset.person, ...boxOf(slip) })).filter(({ left, right }) => right > left),
      boxes: [...document.querySelectorAll('.classic-cast img')].map(img => ({ src: new URL(img.src).pathname, ...boxOf(img) })),
      width: innerWidth, height: innerHeight,
    };
  });
  for (const { id, ...slip } of slips) {
    names += 1;
    if (slip.left < -1 || slip.top < -1 || slip.right > width + 1 || slip.bottom > height + 1) report(where, `the name of ${id} leaves the screen`);
    for (const { person, src, face } of seen) {
      const box = boxes.find(other => other.src === src);
      const toX = part => box.left + part * (box.right - box.left), toY = part => box.top + part * (box.bottom - box.top);
      if (slip.left < toX(face.right) && slip.right > toX(face.left) && slip.top < toY(face.bottom) && slip.bottom > toY(face.top)) report(where, `the name of ${id} lies on the face of ${person.id === id ? 'the same person' : person.id}`);
    }
  }
}

for (const caseId of option('--cases', 'storm-mansion,tang-magistrate,shanghai-room')) {
  const assets = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../data/assets', `${caseId}.json`), 'utf8'));
  const scenario = toScenario(wordless(caseFile(caseId)), assets);
  const plain = src => src.split('?')[0];
  const faces = {};
  const people = scenario.characters.map(({ id, name }) => {
    const { src, sm = src, faceY = 15.5 } = assets.sprites[id].neutral, pictures = [plain(src), plain(sm)];
    for (const picture of pictures) faces[picture] = faceY / 100;
    return { id, name, pictures };
  });
  const rooms = {};
  for (const screen of Object.keys(SCREENS)) {
    if (!SCREENS[screen].sizes.length) continue;
    const room = await RemoteRoom.openClassic(slot, scenario);
    await room.playClassic(screen);
    const { assignedCharacterId } = (await room.classicView()).you;
    rooms[screen] = { room, people: people.map(person => ({ ...person, isYou: person.id === assignedCharacterId })) };
  }
  for (const engine of option('--engines', 'chrome,webkit')) {
    const browser = await launch(engine);
    for (const [screen, { room, people: cast }] of Object.entries(rooms)) {
      for (const size of SCREENS[screen].sizes) {
        const where = `${caseId} ${screen} ${engine} ${size}`, before = [touches, names, wrong.length];
        const { page, problems, close } = await open(browser, size, { url: room.url, state: room.session() });
        if (screen === 'REVEAL') await seeVerdict(page);
        await check(page, where, screen, cast, faces).catch(error => report(where, error.message.split('\n')[0]));
        for (const problem of new Set(problems)) report(where, problem);
        await close();
        if (wrong.length === before[2]) console.log(`✓ ${where}: ${touches - before[0]} touches, ${names - before[1]} names`);
      }
    }
    await browser.close();
  }
}
console.log(wrong.length ? `${wrong.length} wrong` : `${touches} touches and ${names} names, all of them right`);
process.exit(wrong.length ? 1 : 0);
