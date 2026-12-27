'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';

import { Cord, Photo, useSecondTake, useStage } from '@/components/kit';
import { loadBitmap } from '@/lib/client/bitmap';
import { clamp } from '@/lib/math';
import type { EvidenceView, Id, ImageAsset } from '@/types/case';

import { closeTo, grownAt, ringAround } from './approach';
import { heightAt, paintShadow, pickSpots, plain, readBody, SHADOW_SPREAD, tieAt, type Body } from './body';
import { createHandling, type Handling } from './handling';
import { pivotOf, project, scaleOf, seat, transformOf, type Pose, type Seat } from './pose';
import { createRelief, type Relief } from './relief';
import { paintReverse } from './reverse';
import { Ring } from './Ring';

interface SpecimenProps {
  evidence: EvidenceView;
  asset?: ImageAsset;
  /** The detail that is being looked at, and what is written next to it. */
  opened: Id | null;
  note: ReactNode;
  onOpen: (id: Id) => void;
  /** The player has moved the thing: `opened` is no longer in front of them. */
  onMoved: () => void;
  onNear: (near: boolean) => void;
  /** true: its reverse is showing. */
  onSide: (back: boolean) => void;
  /** What moves the thing. Made here, because it needs the elements. */
  handling: Handling | null;
  onHandling: (handling: Handling | null) => void;
  /** The hole in the tag that is tied to it. */
  eyelet: RefObject<HTMLElement | null>;
}

/** Once the picture has arrived and been measured. `relief` is null where the graphics chip does not help. */
interface Thing {
  body: Body;
  relief: Relief | null;
}

/** The smallest ring (px). */
const LEAST = { compact: { width: 62, height: 68 }, regular: { width: 72, height: 78 } };

/** Where the cord to its tag should be tied, by where the tag is. */
const TIE = { beside: { u: 0.72, v: 0.34 }, below: { u: 0.5, v: 0.7 } };

/** A thing on the desk: turn it with a finger, tap it twice to come closer, tap a pencil ring to see what is there. */
export function Specimen({ evidence, asset, opened, note, onOpen, onMoved, onNear, onSide, handling, onHandling, eyelet }: SpecimenProps) {
  const { layout, size, reducedMotion } = useStage();
  const { points } = evidence;
  const reversible = evidence.category === 'photo', flat = reversible || evidence.category === 'document';
  const surface = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), knot = useRef<HTMLElement>(null);
  const relief = useRef<HTMLDivElement>(null), picture = useRef<HTMLDivElement>(null), shadow = useRef<HTMLCanvasElement>(null);
  const rings = useRef(new Map<Id, HTMLElement>());
  const [box, setBox] = useState<DOMRectReadOnly | null>(null);
  const [thing, setThing] = useState<Thing | null>(null);
  const src = asset && (thing ? asset.src : asset.sm ?? asset.src), { isLost, take, onLost } = useSecondTake(src);
  const body = useMemo(() => thing?.body ?? plain(asset ? asset.w / asset.h : 4 / 3), [thing, asset]);
  const spots = useMemo(() => pickSpots(body, points, reversible), [body, points, reversible]);
  const tie = useMemo(() => tieAt(body, TIE[layout === 'tall' ? 'below' : 'beside']), [body, layout]);
  const place = useMemo(() => (box?.width ? seat(body, box) : null), [body, box]);
  const ringSizes = place && spots.map(spot => ringAround(place, spot.size, LEAST[size]));
  const turn = points.findIndex(({ id }) => id === opened);
  const held = box && ringSizes?.[turn] && closeTo(ringSizes[turn], box, layout !== 'tall');

  const paint = useEffectEvent((pose: Pose, place: Seat) => {
    const back = Math.cos(pose.yaw) < 0;
    thing?.relief?.draw(pose, place);
    picture.current!.style.transform = transformOf(pose, place);
    picture.current!.toggleAttribute('data-turned', reversible && back);
    paintShade(shadow.current!, pose, place);
    points.forEach(({ id }, i) => {
      const ring = rings.current.get(id), at = project(pose, place, spots[i], heightAt(body, spots[i].u, spots[i].v));
      if (!ring) return;
      ring.style.transform = `translate(${at.x}px, ${at.y}px)`;
      ring.style.setProperty('--grown', String(grownAt(pose.zoom)));
      ring.toggleAttribute('data-hidden', spots[i].back !== back);
    });
    const tied = project(pose, place, tie, heightAt(body, tie.u, tie.v));
    knot.current!.style.transform = `translate(${tied.x}px, ${tied.y}px)`;
  });

  // A layout effect, so that it stops moving before the elements are gone.
  useLayoutEffect(() => {
    const [ground, room] = [surface.current!, frame.current!];
    const made = createHandling({ surface: ground, above: room, reversible, still: reducedMotion, onFrame: (pose, place) => paint(pose, place), onNear, onMoved, onSide });
    const observer = new ResizeObserver(() => setBox(new DOMRectReadOnly(room.offsetLeft, room.offsetTop, room.offsetWidth, room.offsetHeight)));
    observer.observe(room);
    observer.observe(ground);
    onHandling(made);
    return () => {
      observer.disconnect();
      made.dispose();
      onHandling(null);
    };
  }, [reversible, reducedMotion, onNear, onMoved, onSide, onHandling]);

  useEffect(() => {
    if (!asset) return;
    let current = true, done = () => {};
    const measure = async () => {
      const bitmap = await loadBitmap(asset.src, { premultiplyAlpha: 'premultiply' });
      if (!bitmap) return; // offline: the small picture stays
      const read = readBody(bitmap, flat);
      const back = reversible ? await paintReverse(read.ratio, getComputedStyle(surface.current!).getPropertyValue('--img-paper')) : undefined;
      if (!current) return bitmap.close();
      const made = createRelief(relief.current!, { picture: bitmap, body: read, back, surface: flat ? 'paper' : 'solid' });
      paintShadow(shadow.current!, read);
      setThing({ body: read, relief: made });
      done = () => {
        made?.dispose();
        bitmap.close();
      };
    };
    void measure();
    return () => {
      current = false;
      done();
    };
  }, [asset, flat, reversible]);

  useEffect(() => {
    if (!handling || !place) return;
    const { style } = surface.current!, pivot = pivotOf(place.body);
    const [width, height] = [place.halfWidth * 2, place.halfHeight * 2];
    for (const [name, value] of Object.entries({ width, height, left: place.cx - pivot.u * width, top: place.cy - pivot.v * height })) style.setProperty(`--thing-${name}`, `${value}px`);
    handling.seat(place);
  }, [handling, place]);

  // Again whenever its place has changed: the tag grows with what is written on it.
  const approach = useEffectEvent(() => { if (held) handling?.approach(spots[turn], held); });
  useEffect(() => { approach(); }, [handling, place, turn]);

  return (
    <>
      <div ref={surface} role="group" tabIndex={0} aria-label={`${evidence.title}，方向键转动，回车凑近`} className="specimen">
        <canvas ref={shadow} aria-hidden className="specimen-shadow" />
        <div ref={picture} aria-hidden className="specimen-picture" style={{ transformOrigin: `${pivotOf(body).u * 100}% ${pivotOf(body).v * 100}%` }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed by the asset pipeline */}
          {src && !isLost ? <img key={take} src={src} alt="" draggable={false} onError={onLost} /> : <Photo className="size-full" />}
          {reversible && <i className="specimen-back" style={asset && { '--outline': `url(${asset.src})` } as CSSProperties} />}
        </div>
        <div ref={relief} aria-hidden className="specimen-relief" />
        {points.map(({ id, label, text }, i) => (
          <Ring
            key={id}
            ref={ring => { if (ring) rings.current.set(id, ring); else rings.current.delete(id); }}
            label={label}
            done={text !== undefined}
            open={id === opened}
            size={ringSizes?.[i]}
            lean={spots[i].u < 0.36 ? -1 : spots[i].u > 0.64 ? 1 : 0}
            onPress={() => onOpen(id)}
          />
        ))}
        <i ref={knot} className="specimen-knot" />
        <div ref={frame} className="specimen-frame" style={held ? { '--note-at': `${held.note}px` } as CSSProperties : undefined}>{note}</div>
      </div>
      {/* not before the knot has its place */}
      {box && <Cord from={knot} to={eyelet} />}
    </>
  );
}

/** The shadow falls away from the lamp. The higher the thing is held, the further it goes, and the paler it gets. */
function paintShade({ style }: HTMLCanvasElement, pose: Pose, { halfWidth, body }: Seat): void {
  const spread = scaleOf(pose) * SHADOW_SPREAD * (1 + pose.lift * 0.03), pivot = pivotOf(body);
  const away = (part: number, turned: number) => (part + pose.lift * 0.05 + Math.sin(turned) * 0.05) * halfWidth * 2 * pose.zoom;
  // Stretched from the middle of the picture, while everything else turns around the middle of what is visible.
  const [offX, offY] = [(0.5 - pivot.u) * halfWidth * 2 * pose.zoom, (0.5 - pivot.v) * halfWidth * 2 * pose.zoom / body.ratio];
  style.transform = `translate(${pose.x + offX + away(0.035, pose.yaw)}px, ${pose.y + offY + away(0.06, pose.pitch)}px) scale(${spread * (Math.cos(pose.yaw) || 0.01)}, ${spread * Math.cos(pose.pitch)})`;
  style.opacity = String(clamp(1 - pose.lift * 0.3, 0, 1));
}
