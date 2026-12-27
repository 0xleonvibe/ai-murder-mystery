// What a finger finds in a room (components/case/scene): in every case and on every screen, whoever touches a mark gets the
// place it belongs to, no name covers another, and what lies under a slip does not count as seen. Prints ids and numbers only.

import { wayToSee, type Box, type Point, type Size } from '../components/case/scene/box.ts';
import { namesOf, type Side } from '../components/case/scene/placeNames.ts';
import { heartOf, marksOf, numbersOf, spanOf, spotAt, targetOf } from '../components/case/scene/spots.ts';
import { restInSight } from '../components/kit/stage/restInSight.ts';
import { listCases } from '../lib/cases/registry.ts';
import type { HotspotRect, HotspotView, Id } from '@/types/case';
import { check, finish } from './support/check.ts';

const spot = (id: Id, rect: HotspotRect): HotspotView => ({ id, label: id, rect, done: false });
const IPAD: Size = { width: 1230, height: 820 };
const isSame = (a: Point | undefined, b: Point) => a !== undefined && Math.hypot(a.x - b.x, a.y - b.y) < 1e-9;

console.log('Marks:');
const alone = [spot('large', { x: 10, y: 10, w: 40, h: 60 }), spot('small', { x: 70, y: 70, w: 2, h: 2 })];
const apart = marksOf(alone, IPAD);
check('stand in the middle of what lies free', isSame(apart.get('large'), { x: 30, y: 40 }) && isSame(apart.get('small'), { x: 71, y: 71 }));
const oneSided = [spot('leaning', { x: 10, y: 10, w: 40, h: 60, mark: { x: 14, y: 20 } })];
check('or where the thing is in its box', isSame(marksOf(oneSided, IPAD).get('leaning'), { x: 14, y: 20 }));
check('a thing smaller than a fingertip is found all around it', spotAt(alone, { x: 71 + (20 / IPAD.width) * 100, y: 71 }, IPAD)?.id === 'small');

const inFront = [spot('large', { x: 10, y: 10, w: 40, h: 60 }), spot('small', { x: 25, y: 35, w: 10, h: 10 })];
const beside = marksOf(inFront, IPAD);
check('something stands before its middle: a touch there is for that', spotAt(inFront, { x: 30, y: 40 }, IPAD)?.id === 'small');
check('the mark of the large one goes beside it, that of the small one stays', isSame(beside.get('small'), { x: 30, y: 40 }) && spotAt(inFront, beside.get('large')!, IPAD)?.id === 'large');

const dropped = [spot('door', { x: 10, y: 10, w: 40, h: 60, mark: { x: 30, y: 66 } }), spot('doorstep', { x: 10, y: 60, w: 48, h: 10 })];
check('a mark that stands on something in front is still what it is', spotAt(dropped, { x: 30, y: 65.5 }, IPAD)?.id === 'door' && spotAt(dropped, { x: 40, y: 66 }, IPAD)?.id === 'doorstep');
check('and the one in front moves its own out of the way', spotAt(dropped, marksOf(dropped, IPAD).get('doorstep')!, IPAD)?.id === 'doorstep');

const twins = [spot('one', { x: 10, y: 10, w: 20, h: 20 }), spot('two', { x: 10, y: 10, w: 20, h: 20 })];
check('two that cover each other completely do not break it', marksOf(twins, IPAD).size === 2);

console.log('What a finger wants to look at:');
const room = [
  { ...spot('cupboard', { x: 10, y: 10, w: 50, h: 60 }), done: true }, spot('letter', { x: 70, y: 60, w: 10, h: 8 }),
  { id: 'chest', rect: { x: 80, y: 10, w: 16, h: 20 }, text: 'locked' },
];
const roomMarks = marksOf(room, IPAD), meant = (at: Point, open?: Id) => targetOf(room, roomMarks, at, IPAD, open);
check('a touch away from the mark says where it was', isSame(meant({ x: 14, y: 14 })?.touched, { x: 14, y: 14 }) && meant({ x: 75, y: 64 })?.touched === undefined);
check('nothing is there beside all of them', meant({ x: 65, y: 90 }) === undefined);
check('a place that is still closed is found as well', meant({ x: 88, y: 20 })?.place.id === 'chest');
check('with something open, a new place is next', meant({ x: 75, y: 64 }, 'chest')?.place.id === 'letter');
check('one that has been searched only by its mark', meant({ x: 14, y: 14 }, 'letter') === undefined && meant({ x: 35, y: 40 }, 'letter')?.place.id === 'cupboard');
check('and the place it came from closes it', meant({ x: 75, y: 64 }, 'letter') === undefined);

console.log('The way into sight:');
// A phone held upright, with a slip in one corner and two faces in another.
const view: Box = { left: 14, top: 66, right: 400, bottom: 690 }, slip: Box = { left: -18, top: -34, right: 75, bottom: 173 }, faces: Box = { left: -12, top: 576, right: 258, bottom: 714 };
const sideways: Box = { left: -300, top: 0, right: 300, bottom: 0 }, seen = (at: Point, reach = sideways, around = 0) => wayToSee(at, view, [slip, faces], reach, around);
const isWay = (way: Point, x: number, y = 0) => Math.abs(way.x - x) < 0.001 && Math.abs(way.y - y) < 0.001;
check('what can be seen stays where it is, right beside a slip as well', isWay(seen({ x: 200, y: 300 }), 0) && isWay(seen({ x: 74.8, y: 100 }), 0));
check('from outside it comes as far as the edge', isWay(seen({ x: 460, y: 300 }), -60) && isWay(seen({ x: 460, y: 300 }, sideways, 24), -84));
check('it comes out from under a slip by the shortest way', isWay(seen({ x: 50.7, y: 100 }), 24.3) && isWay(seen({ x: 200, y: 650 }), 58));
check('up or down where the picture moves like that', isWay(seen({ x: 30, y: 140 }, { left: 0, top: -90, right: 0, bottom: 90 }), 0, 33) && isWay(seen({ x: 5, y: 140 }, { left: -9, top: -90, right: 9, bottom: 90 }), 9, 33));
check('from outside it does not end up under one', isWay(seen({ x: -20, y: 100 }), 95));
check('where there is no way out it stays', isWay(seen({ x: 30, y: 100 }, { left: 0, top: 0, right: 0, bottom: 0 }), 0));

console.log('Numbers:');
const taken = (id: Id, ...gave: Id[]): HotspotView => ({ ...spot(id, { x: 0, y: 0, w: 9, h: 9 }), done: true, gave });
const found = ['ev_9', 'ev_2', 'ev_5'].map(id => ({ id })), numbered = (...spots: HotspotView[]) => [...numbersOf(spots, found)].map(entry => entry.join()).join(' ');
check('what was found first is number one, wherever it stands in the room', numbered(taken('a', 'ev_5'), spot('b', { x: 0, y: 0, w: 9, h: 9 }), taken('c', 'ev_9')) === 'c,1 a,2');
check('a place that opens later changes none of them', numbered(taken('new', 'ev_5'), taken('a', 'ev_2'), taken('c', 'ev_9')) === 'c,1 a,2 new,3');

console.log('Before anybody moves the picture:');
const TABLET = { left: 74, width: 1230, screen: 1180 };
check('it stays where it is if everything is in sight', restInSight(99, [20, 80], TABLET) === 99);
check('it comes out from behind the navigation as far as it takes', restInSight(99, [6, 80], TABLET) === 0.06 * 1230 - 34);
check('it goes the other way for the last one', restInSight(74, [30, 98], { ...TABLET, width: 1200 }) === 74 + 0.98 * 1200 + 34 - 1180);
check('without room for all, those behind the navigation come first', restInSight(200, [5, 97], { ...TABLET, width: 1500 }) === 0.05 * 1500 - 34);
check('and without a navigation it starts where it is most interesting', restInSight(451, [5, 97], { left: 0, width: 1266, screen: 390 }) === 451);

console.log('Every room of every case, on every screen:');
/** Of the part of the screen the picture has. */
const VIEWS: Size[] = [
  [1180, 820], [820, 1180], [1024, 768], [768, 1024], [1366, 1024], [1280, 800], [800, 1280], [590, 820], [390, 844], [844, 390], [360, 640], [640, 360], [1920, 1080],
].map(([width, height]) => ({ width, height }));
/** A finger that comes down this far beside the mark still finds the place. */
const ASTRAY_PX = 14;
const AROUND = [0, 1, 2, 3, 4, 5, 6, 7].map(eighth => (eighth * Math.PI) / 4);

/** Like the chits in Names.css, which are a little higher because they are not quite straight. */
const boxOfName = (label: string, mark: Point, { left, above }: Side, picture: Size) => {
  const width = [...label].length * 16 + 24, x = (mark.x / 100) * picture.width + (left ? -26 - width : 26), y = (mark.y / 100) * picture.height + (above ? -28 - 32 : 28);
  return { left: x, top: y, right: x + width, bottom: y + 32 };
};
type NameBox = ReturnType<typeof boxOfName>;
const isApart = (a: NameBox, b: NameBox) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

for (const { file, assets, rects } of listCases()) {
  const outside = Object.entries(rects).filter(([, rect]) => {
    const { x, y } = heartOf(rect);
    return x < rect.x || y < rect.y || x > rect.x + rect.w || y > rect.y + rect.h;
  });
  check(`${file.id}: everything is inside its box`, outside.length === 0, outside.map(([id]) => id).join(', '));
  const wrong = VIEWS.flatMap(view => file.scenes.flatMap(scene => {
    const art = assets?.scenes[scene.id], ratio = art ? art.w / art.h : 1.5;
    const picture = { width: Math.max(view.width, view.height * ratio), height: Math.max(view.height, view.width / ratio) };
    const spots = scene.hotspots.map(({ id }) => spot(id, rects[id]));
    const marks = marksOf(spots, picture);
    return spots.filter(({ id }) => {
      const { x, y } = marks.get(id)!;
      const near = AROUND.map(angle => ({ x: x + ((Math.cos(angle) * ASTRAY_PX) / picture.width) * 100, y: y + ((Math.sin(angle) * ASTRAY_PX) / picture.height) * 100 }));
      return [{ x, y }, ...near].some(point => spotAt(spots, point, picture)?.id !== id);
    }).map(({ id }) => `${id} at ${view.width}x${view.height}`);
  }));
  const covered = VIEWS.flatMap(view => file.scenes.flatMap(scene => {
    const art = assets?.scenes[scene.id], ratio = art ? art.w / art.h : 1.5;
    const picture = { width: Math.max(view.width, view.height * ratio), height: Math.max(view.height, view.width / ratio) };
    const spots = scene.hotspots.map(({ id, label }) => ({ ...spot(id, rects[id]), label })), marks = marksOf(spots, picture), sides = namesOf(spots, marks, picture);
    const names = spots.map(({ id, label }) => ({ id, box: boxOfName(label, marks.get(id)!, sides.get(id)!, picture) }));
    return names.filter(({ box }, i) => box.left < 0 || box.right > picture.width || box.top < 0 || box.bottom > picture.height || names.some((other, k) => k > i && !isApart(box, other.box)))
      .map(({ id }) => `${id} at ${view.width}x${view.height}`);
  }));
  check(`${file.id}: every name can be read`, covered.length === 0, covered.join(', '));
  // On a tablet that lies on its side. The picture starts out with its middle in the middle of the screen.
  const hidden = VIEWS.filter(({ width, height }) => width >= 900 && height >= 600).flatMap(view => file.scenes.flatMap(scene => {
    const art = assets?.scenes[scene.id], ratio = art ? art.w / art.h : 1.5, width = Math.max(view.width, view.height * ratio), left = TABLET.left;
    const spots = scene.hotspots.map(({ id }) => spot(id, rects[id]));
    const rest = left + Math.max(0, ((art?.focusX ?? 50) / 100) * width - view.width / 2);
    const scrolled = Math.min(left + width - view.width, Math.max(0, restInSight(rest, spanOf(spots)!, { left, width, screen: view.width })));
    return spots.filter(({ rect }) => left + (heartOf(rect).x / 100) * width - scrolled < left).map(({ id }) => `${id} at ${view.width}x${view.height}`);
  }));
  check(`${file.id}: nothing rests behind the navigation`, hidden.length === 0, hidden.join(', '));
  check(`${file.id}, ${file.scenes.flatMap(({ hotspots }) => hotspots).length} places`, wrong.length === 0, wrong.join(', '));
}

finish();
