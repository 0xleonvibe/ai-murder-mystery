import { spring } from '@/components/kit';

import { ARRIVING, REST, type Pose } from './pose';

const KEYS = Object.keys(REST) as (keyof Pose)[];
const SPRING = { stiffness: 210, damping: 25 };
/** Seconds that one frame moves it on at most: a slow device does not see it slow down, a stutter does not make it jump. */
const LONGEST_FRAME = 0.1;

export interface Motion {
  /** Where it is, and where it is going. Both may be written to. */
  readonly now: Pose;
  readonly goal: Pose;
  /** It has somewhere to go again. */
  wake: () => void;
  /** At once, and not with the next frame. */
  draw: () => void;
  stop: () => void;
}

/** A pose on springs. Reports every frame in which something moves. `still`: straight to where it is going. */
export function createMotion(still: boolean, onFrame: (pose: Pose) => void): Motion {
  const now: Pose = { ...(still ? REST : ARRIVING) }, goal: Pose = { ...REST }, speed: Pose = { ...REST, zoom: 0 };
  let frame = 0, last = 0;

  function tick(): void {
    frame = 0;
    const time = performance.now(), elapsed = Math.min(LONGEST_FRAME, (time - last) / 1000);
    last = time;
    let moving = false;
    for (const key of KEYS) {
      [now[key], speed[key]] = still ? [goal[key], 0] : spring(now[key], speed[key], goal[key], SPRING, elapsed);
      const fine = key === 'x' || key === 'y' ? 0.1 : 0.0004;
      if (Math.abs(goal[key] - now[key]) < fine && Math.abs(speed[key]) < fine * 10) [now[key], speed[key]] = [goal[key], 0];
      else moving = true;
    }
    onFrame(now);
    if (moving) frame = requestAnimationFrame(tick);
  }

  return {
    now,
    goal,
    wake: () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    draw: () => {
      cancelAnimationFrame(frame);
      last = performance.now();
      tick();
    },
    stop: () => cancelAnimationFrame(frame),
  };
}
