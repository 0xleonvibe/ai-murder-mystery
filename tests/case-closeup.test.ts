// A piece of evidence seen from close by (components/case/dossier/closeup). Where the pencil rings go: on the detail where
// the picture tools have found it, and otherwise where its name points to. And where the thing itself is: always on the
// screen as a whole, until somebody comes closer. Prints ids and numbers only.

import { closeTo, grownAt, ringAround } from '../components/case/dossier/closeup/approach.ts';
import { pickSpots, plain } from '../components/case/dossier/closeup/body.ts';
import { ARRIVING, NEAR, project, REST, seat, type Pose } from '../components/case/dossier/closeup/pose.ts';
import { projectCase } from '../lib/case-engine/index.ts';
import { listCases } from '../lib/cases/registry.ts';
import type { EvidenceView } from '@/types/case';
import { check, finish } from './support/check.ts';
import { ACT1, Game } from './support/game.ts';

type Detail = EvidenceView['points'][number];
const detail = (label: string, at?: Detail['at']): Detail => ({ id: label, label, at });
const body = plain(4 / 3);

console.log('Rings:');
const [seam, lid, base, stamp] = pickSpots(body, [detail('接缝', { x: 88, y: 6, w: 8, h: 6 }), detail('盖子'), detail('底部'), detail('背面的字')], true);
check('a detail that was found on the picture is ringed there, also at the rim', seam.u === 0.88 && seam.v === 0.06 && !seam.back);
check('its size is known, that of a guess is not', seam.size?.w === 0.08 && seam.size.h === 0.06 && [lid, base, stamp].every(({ size }) => size === undefined));
check('the others go where their names say', lid.v < 0.5 && base.v > 0.5 && stamp.back);
const [front, back] = pickSpots(body, [detail('背面', { x: 40, y: 40, w: 10, h: 10 }), detail('背面')], true);
check('and the reverse counts only for what is not to be seen from the front', !front.back && back.back);
const crowd = pickSpots(body, [detail('花纹'), detail('缺口', { x: 50, y: 50, w: 10, h: 10 }), detail('划痕')], false);
check('no two rings together', crowd.every((one, i) => crowd.slice(i + 1).every(other => Math.hypot(one.u - other.u, one.v - other.v) > 0.2)), JSON.stringify(crowd));

console.log('On the desk:');
const frame = { left: 40, top: 40, width: 714, height: 740 };
const CORNERS = [{ u: 0, v: 0 }, { u: 1, v: 0 }, { u: 0, v: 1 }, { u: 1, v: 1 }];
/** Px by which a picture of this shape sticks out of its frame, so far (1–0) from lying still. */
const beyond = (ratio: number, part: number): number => {
  const pose = Object.fromEntries(Object.entries(REST).map(([key, value]) => [key, value + (ARRIVING[key as keyof Pose] - value) * part])) as unknown as Pose;
  const place = seat(plain(ratio), frame), corners = CORNERS.map(corner => project(pose, place, corner, 0));
  return Math.max(...corners.map(({ x, y }) => Math.max(Math.abs(x - place.cx) - frame.width / 2, Math.abs(y - place.cy) - frame.height / 2)));
};
const most = Math.max(...[0.55, 1, 1.8].flatMap(ratio => Array.from({ length: 21 }, (_, i) => beyond(ratio, i / 20))));
check('while it arrives, the whole thing stays within its place', most < 5, `up to ${most.toFixed(1)} px beyond`);

console.log('A detail and its note:');
const least = { width: 72, height: 78 }, place = seat(plain(1), frame);
const [guess, small, large, huge] = [undefined, { w: 0.04, h: 0.03 }, { w: 0.25, h: 0.2 }, { w: 0.9, h: 0.5 }].map(detail => ringAround(place, detail, least));
check('a ring is never too small for a finger', [guess, small].every(ring => ring.width === 72 && ring.height === 78));
check('it goes round what there is to see', large.width > 0.25 * 714 && large.height > 0.2 * 714, JSON.stringify(large));
check('but not round half of the picture', huge.width === 0.4 * 714 && huge.height === 0.4 * 714, JSON.stringify(huge));
for (const [name, box, beside] of [['on a tablet', frame, true], ['on a tablet held upright', { left: 20, top: 22, width: 780, height: 690 }, false], ['on a phone', { left: 20, top: 18, width: 420, height: 376 }, true], ['on a phone held upright', { left: 20, top: 22, width: 372, height: 485 }, false]] as const) {
  const rings = [undefined, { w: 0.12, h: 0.1 }, { w: 0.25, h: 0.2 }, { w: 0.9, h: 0.5 }].map(detail => ringAround(seat(plain(1), box), detail, least));
  const held = rings.map(ring => closeTo(ring, box, beside));
  const [from, long] = beside ? [box.left, box.width] : [box.top, box.height];
  const clear = held.every(({ zoom, x, y, note }, i) => {
    const middle = (beside ? x : y) - from, half = (rings[i][beside ? 'width' : 'height'] * grownAt(zoom)) / 2;
    return zoom >= 1 && zoom <= NEAR && middle - half > -1 && middle + half < note && note < long * 0.6;
  });
  check(`${name} the whole ring is seen next to its note`, clear && held[0].zoom === NEAR, held.map(({ zoom, note }) => `${zoom.toFixed(2)} ${note.toFixed(0)}`).join('  '));
}

console.log('What the player is told:');
const game = new Game().all(...ACT1.filter(({ type }) => type !== 'examine'));
const rects = { ex_01: { x: 20, y: 30, w: 10, h: 20 } };
const points = projectCase(game.file, game.state, { roomId: 'room-1', code: 'ABCDE', rev: 1, detectives: [], llm: 'offline', assets: null, rects }).evidence.flatMap(card => card.points);
check('the place of a detail, but not yet what is there', JSON.stringify(points.find(({ id }) => id === 'ex_01')?.at) === '{"x":25,"y":40,"w":10,"h":20}' && points.every(({ text }) => text === undefined), JSON.stringify(points));
check('and nothing about a place nobody has found', points.every(({ id, at }) => id === 'ex_01' || at === undefined));

for (const { file, rects } of listCases()) {
  const details = file.evidence.flatMap(({ examine }) => examine ?? []).filter(({ id }) => rects[id]);
  const wrong = details.filter(({ id }) => {
    const { x, y, w, h } = rects[id];
    return w <= 0 || h <= 0 || x < 0 || y < 0 || x + w > 100.1 || y + h > 100.1;
  });
  check(`${file.id}: ${details.length} found on their pictures`, wrong.length === 0, wrong.map(({ id }) => id).join(' '));
}

finish();
