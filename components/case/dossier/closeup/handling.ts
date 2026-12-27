// A thing in the hand: it follows one finger, stays as it was turned, comes closer and swings into place. How it is
// drawn is decided elsewhere; this reports a pose for every frame in which something moves.

import { clamp } from '@/lib/math';

import { heightAt, type Spot } from './body';
import { followFinger, followKeys, type Hold } from './input';
import { createMotion } from './motion';
import { NEAR, project, type Pose, type Seat } from './pose';

/** As far as it can be turned before one would see that there is nothing behind it. */
const LIMIT = { yaw: 0.6, pitch: 0.46 };
const RADIANS_PER_PX = 0.0058;
/** Leans under a finger that only rests on it. */
const LEAN = 0.07;
/** One press of an arrow key: from close by in px, or else in radians. */
const STEP = { px: 70, yaw: 0.16, allRound: 0.4, pitch: 0.14 };

interface HandlingOptions {
  /** Where fingers land. It also listens to the arrow keys. */
  surface: HTMLElement;
  /** What lies on the thing. */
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
  let place: Seat | undefined, near = false, back = false;
  const motion = createMotion(still, pose => {
    const behind = Math.cos(pose.yaw) < 0;
    if (behind !== back) onSide((back = behind));
    onFrame(pose, place!);
  });
  const { now, goal } = motion;

  const setNear = (value: boolean) => { if (value !== near) onNear((near = value)); };

  /** The angle of the side that is being looked at. */
  const facing = () => (reversible ? Math.round(goal.yaw / Math.PI) * Math.PI : 0);

  /** On its way, but not beyond what can be shown. */
  function go(): void {
    if (!place) return;
    const face = facing(), reach = near ? goal.zoom * 0.85 : 0;
    goal.yaw = face + clamp(goal.yaw - face, -LIMIT.yaw, LIMIT.yaw);
    goal.pitch = clamp(goal.pitch, -LIMIT.pitch, LIMIT.pitch);
    goal.x = clamp(goal.x, -place.halfWidth * reach, place.halfWidth * reach);
    goal.y = clamp(goal.y, -place.halfHeight * reach, place.halfHeight * reach);
    motion.wake();
  }

  function approach(spot?: Spot, to?: { zoom: number; x: number; y: number }): void {
    if (!place) return;
    // It turns what is being looked at towards the player.
    if (spot) {
      goal.yaw = facing() + (spot.back !== back ? Math.PI : 0) + (spot.back ? spot.u - 0.5 : 0.5 - spot.u) * 0.5;
      goal.pitch = (0.5 - spot.v) * 0.4;
    }
    Object.assign(goal, { zoom: to?.zoom ?? NEAR, x: 0, y: 0, lift: 0 });
    const at = spot && project(goal, place, spot, heightAt(place.body, spot.u, spot.v));
    if (at && to) Object.assign(goal, { x: to.x - at.x, y: to.y - at.y });
    setNear(true);
    motion.wake();
  }

  function retreat(): void {
    const face = facing();
    Object.assign(goal, { zoom: 1, x: 0, y: 0, pitch: goal.pitch * 0.4, yaw: face + (goal.yaw - face) * 0.4 });
    setNear(false);
    go();
  }

  /** Where a finger is, from the middle of the thing. */
  function fromMiddle(x: number, y: number, { cx, cy }: Seat): [x: number, y: number] {
    const { left, top } = surface.getBoundingClientRect();
    return [x - left - cx, y - top - cy];
  }

  function shift(dx: number, dy: number): void {
    goal.x += dx;
    goal.y += dy;
  }

  function turn(yaw: number, pitch: number): void {
    goal.yaw += yaw;
    goal.pitch += pitch;
  }

  /** Heavier the further it has been turned: the part of a movement that it follows. */
  const give = (angle: number, by: number, limit: number) => (angle * by < 0 ? 1 : clamp(1.35 - Math.abs(angle) / limit, 0.12, 1));

  const hold: Hold = {
    grasp: (x, y) => {
      if (!place) return false;
      goal.lift = 1;
      if (!near) {
        const [across, down] = fromMiddle(x, y, place);
        goal.yaw = now.yaw - clamp(across / place.halfWidth, -1, 1) * LEAN;
        goal.pitch = now.pitch - clamp(down / place.halfHeight, -1, 1) * LEAN;
      }
      motion.wake();
      return true;
    },
    begin: onMoved,
    drag: (dx, dy) => {
      if (near) shift(dx, dy);
      else turn(dx * RADIANS_PER_PX * (reversible ? 1 : give(goal.yaw, dx, LIMIT.yaw)), dy * RADIANS_PER_PX * give(goal.pitch, dy, LIMIT.pitch));
      // Under a finger it follows at once; the spring is for everything else.
      for (const key of ['yaw', 'pitch', 'x', 'y'] as const) now[key] += (goal[key] - now[key]) * 0.6;
      motion.wake();
    },
    release: (dx, dy) => {
      goal.lift = 0;
      if (near) shift(dx, dy);
      else turn(dx * RADIANS_PER_PX, dy * RADIANS_PER_PX);
      go();
    },
    tapTwice: (x, y) => {
      if (!place) return;
      onMoved();
      if (near) return retreat();
      const [across, down] = fromMiddle(x, y, place);
      approach();
      // What was under the finger stays there.
      shift(across * (1 - NEAR), down * (1 - NEAR));
      go();
    },
    step: (dx, dy) => {
      onMoved();
      if (near) shift(-dx * STEP.px, -dy * STEP.px);
      else turn(dx * (reversible ? STEP.allRound : STEP.yaw), dy * STEP.pitch);
      go();
    },
    press: () => {
      onMoved();
      if (near) retreat();
      else approach();
    },
  };
  const listening = new AbortController();
  followFinger(surface, above, hold, listening.signal);
  followKeys(surface, hold, listening.signal);

  return {
    seat: next => {
      // From where it was seen last it glides to the new place, for example when its tag has become longer.
      if (place) {
        now.x += place.cx - next.cx;
        now.y += place.cy - next.cy;
        now.zoom *= place.halfWidth / next.halfWidth;
      }
      place = next;
      go();
      // Whatever hangs on it must not wait for a frame in the old place.
      motion.draw();
    },
    approach,
    retreat,
    turnOver: () => {
      goal.yaw = facing() + Math.PI;
      goal.pitch = 0;
      go();
    },
    dispose: () => {
      listening.abort();
      motion.stop();
    },
  };
}
