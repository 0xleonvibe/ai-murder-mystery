// A thing in the hand: it follows one finger, stays as it was turned, comes closer and swings into place. How it is
// drawn is decided elsewhere; this reports a pose for every frame in which something moves.

import { spring } from '@/components/kit';

import { clamp, heightAt, type Spot } from './body';
import { ARRIVING, NEAR, project, REST, type Pose, type Seat } from './pose';

const KEYS = Object.keys(REST) as (keyof Pose)[];

/** As far as it can be turned before one would see that there is nothing behind it. */
const LIMIT = { yaw: 0.6, pitch: 0.46 };
const RADIANS_PER_PX = 0.0058;
/** Leans under a finger that only rests on it. */
const LEAN = 0.07;
const SLOP_PX = 7;
const DOUBLE_TAP = { ms: 330, px: 36 };
/** Seconds of its own movement that a turn carries on after the finger has let go. */
const CARRY = 0.12;

const SPRING = { stiffness: 210, damping: 25 };
/** Seconds that one frame moves it on at most: a slow device does not see it slow down, a stutter does not make it jump. */
const LONGEST_FRAME = 0.1;

interface HandlingOptions {
  /** Where fingers land. It also listens to the arrow keys. */
  surface: HTMLElement;
  /** What lies on the thing. A finger there is not meant for the thing: it scrolls a note. */
  above: HTMLElement;
  /** Has a reverse and can be turned all the way round. */
  reversible: boolean;
  /** Straight to where it is going. */
  still: boolean;
  onFrame: (pose: Pose, place: Seat) => void;
  /** It is being looked at from close by, or no longer. */
  onNear: (near: boolean) => void;
  /** The player moved it: whatever was pointed out is no longer what this is about. */
  onMoved: () => void;
  onSide: (back: boolean) => void;
}

export interface Handling {
  seat: (place: Seat) => void;
  /** Closer to the middle of the thing, or to a detail: this near, and with the detail there (px on the surface). */
  approach: (spot?: Spot, to?: { zoom: number; x: number; y: number }) => void;
  retreat: () => void;
  turnOver: () => void;
  dispose: () => void;
}

export function createHandling({ surface, above, reversible, still, onFrame, onNear, onMoved, onSide }: HandlingOptions): Handling {
  let place: Seat | undefined;
  const now: Pose = still ? { ...REST } : { ...ARRIVING }, goal: Pose = { ...REST }, speed: Pose = { ...REST, zoom: 0 };
  let near = false, back = false;
  let frame = 0, last = 0;
  let drag: { id: number; x: number; y: number; moved: boolean; at: number; flow: { x: number; y: number } } | undefined;
  let tapped = { at: 0, x: 0, y: 0 };

  // ───────── movement ─────────

  function wake(): void {
    if (!place || frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function tick(): void {
    frame = 0;
    const time = performance.now(), elapsed = Math.min(LONGEST_FRAME, (time - last) / 1000);
    last = time;
    let moving = false;
    for (const key of KEYS) {
      [now[key], speed[key]] = still ? [goal[key], 0] : spring(now[key], speed[key], goal[key], SPRING, elapsed);
      const fine = key === 'x' || key === 'y' ? 0.1 : 0.0004;
      if (Math.abs(goal[key] - now[key]) < fine && Math.abs(speed[key]) < fine * 10) {
        now[key] = goal[key];
        speed[key] = 0;
      } else moving = true;
    }
    const behind = Math.cos(now.yaw) < 0;
    if (behind !== back) onSide((back = behind));
    onFrame(now, place!);
    if (moving) frame = requestAnimationFrame(tick);
  }

  const setNear = (value: boolean) => { if (value !== near) onNear((near = value)); };

  /** The angle of the side that is being looked at. */
  const facing = (yaw: number) => (reversible ? Math.round(yaw / Math.PI) * Math.PI : 0);

  /** Back within what can be shown. */
  function hold(): void {
    const face = facing(goal.yaw);
    goal.yaw = face + clamp(goal.yaw - face, -LIMIT.yaw, LIMIT.yaw);
    goal.pitch = clamp(goal.pitch, -LIMIT.pitch, LIMIT.pitch);
    if (!place) return;
    const [width, height] = near ? [place.halfWidth * goal.zoom * 0.85, place.halfHeight * goal.zoom * 0.85] : [0, 0];
    goal.x = clamp(goal.x, -width, width);
    goal.y = clamp(goal.y, -height, height);
  }

  function approach(spot?: Spot, to?: { zoom: number; x: number; y: number }): void {
    if (!place) return;
    // It turns what is being looked at towards the player.
    if (spot) {
      goal.yaw = facing(goal.yaw) + (spot.back !== back ? Math.PI : 0) + (spot.back ? spot.u - 0.5 : 0.5 - spot.u) * 0.5;
      goal.pitch = (0.5 - spot.v) * 0.4;
    }
    Object.assign(goal, { zoom: to?.zoom ?? NEAR, x: 0, y: 0, lift: 0 });
    const at = spot && project(goal, place, spot, heightAt(place.body, spot.u, spot.v));
    if (at && to) Object.assign(goal, { x: to.x - at.x, y: to.y - at.y });
    setNear(true);
    wake();
  }

  function retreat(): void {
    Object.assign(goal, { zoom: 1, x: 0, y: 0, pitch: goal.pitch * 0.4, yaw: facing(goal.yaw) + (goal.yaw - facing(goal.yaw)) * 0.4 });
    setNear(false);
    wake();
  }

  // ───────── the finger ─────────

  const listening = new AbortController(), { signal } = listening;

  surface.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !place || above.contains(event.target as Node)) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, at: event.timeStamp, flow: { x: 0, y: 0 } };
    goal.lift = 1;
    if (!near) {
      const box = surface.getBoundingClientRect();
      goal.yaw = now.yaw + clamp((event.clientX - box.left - place.cx) / place.halfWidth, -1, 1) * -LEAN;
      goal.pitch = now.pitch + clamp((event.clientY - box.top - place.cy) / place.halfHeight, -1, 1) * -LEAN;
    }
    wake();
  }, { signal });

  window.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < SLOP_PX) return;
    if (!drag.moved) onMoved();
    const seconds = Math.max(0.004, (event.timeStamp - drag.at) / 1000);
    drag = { ...drag, moved: true, x: event.clientX, y: event.clientY, at: event.timeStamp, flow: { x: dx / seconds, y: dy / seconds } };
    if (near) {
      goal.x += dx;
      goal.y += dy;
    } else {
      // Heavier the further it has been turned.
      const face = facing(goal.yaw), give = (angle: number, limit: number, by: number) => (reversible || angle * by < 0 ? 1 : clamp(1.35 - Math.abs(angle) / limit, 0.12, 1));
      goal.yaw += dx * RADIANS_PER_PX * give(goal.yaw - face, LIMIT.yaw, dx);
      goal.pitch += dy * RADIANS_PER_PX * clamp(goal.pitch * dy < 0 ? 1 : 1.35 - Math.abs(goal.pitch) / LIMIT.pitch, 0.12, 1);
    }
    // Under a finger it follows at once; the spring is for everything else.
    for (const key of ['yaw', 'pitch', 'x', 'y'] as const) now[key] += (goal[key] - now[key]) * 0.6;
    wake();
  }, { capture: true, signal });

  function release(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.id) return;
    const { moved, flow, at } = drag;
    drag = undefined;
    goal.lift = 0;
    const fresh = event.timeStamp - at < 60;
    if (moved && !near && fresh) {
      goal.yaw += flow.x * RADIANS_PER_PX * CARRY;
      goal.pitch += flow.y * RADIANS_PER_PX * CARRY;
    } else if (moved && fresh) {
      goal.x += flow.x * CARRY;
      goal.y += flow.y * CARRY;
    }
    hold();
    wake();
    if (!moved && event.type === 'pointerup' && !(event.target as Element).closest?.('button')) tap(event);
  }
  window.addEventListener('pointerup', release, { capture: true, signal });
  window.addEventListener('pointercancel', release, { capture: true, signal });

  function tap({ clientX: x, clientY: y, timeStamp }: PointerEvent): void {
    const twice = timeStamp - tapped.at < DOUBLE_TAP.ms && Math.hypot(x - tapped.x, y - tapped.y) < DOUBLE_TAP.px;
    tapped = { at: twice ? 0 : timeStamp, x, y };
    if (!twice || !place) return;
    onMoved();
    if (near) return retreat();
    const box = surface.getBoundingClientRect(), [fromX, fromY] = [x - box.left - place.cx, y - box.top - place.cy];
    approach();
    // What was under the finger stays there.
    Object.assign(goal, { x: fromX * (1 - NEAR), y: fromY * (1 - NEAR) });
    hold();
  }

  surface.addEventListener('keydown', event => {
    if (event.target !== event.currentTarget) return;
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [0, 0];
    if (dx || dy) {
      onMoved();
      if (near) Object.assign(goal, { x: goal.x - dx * 70, y: goal.y - dy * 70 });
      else Object.assign(goal, { yaw: goal.yaw + dx * (reversible ? 0.4 : 0.16), pitch: goal.pitch + dy * 0.14 });
      hold();
      wake();
    } else if (event.key === 'Enter' || event.key === ' ') {
      onMoved();
      if (near) retreat();
      else approach();
    } else return;
    event.preventDefault();
  }, { signal });

  return {
    seat: next => {
      // From where it was seen last it glides to the new place, for example when its tag has become longer.
      if (place) {
        now.x += place.cx - next.cx;
        now.y += place.cy - next.cy;
        now.zoom *= place.halfWidth / next.halfWidth;
      }
      place = next;
      hold();
      // Drawn at once: whatever hangs on it must not wait for a frame in the old place.
      cancelAnimationFrame(frame);
      frame = 0;
      last = performance.now();
      tick();
    },
    approach,
    retreat,
    turnOver: () => {
      goal.yaw = facing(goal.yaw) + Math.PI;
      goal.pitch = 0;
      wake();
    },
    dispose: () => {
      listening.abort();
      cancelAnimationFrame(frame);
    },
  };
}
