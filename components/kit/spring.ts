export interface Spring {
  stiffness: number;
  damping: number;
}

/** Seconds. In longer steps a hard spring would overshoot for ever. */
const TICK = 1 / 240;

/** A number that hangs on a spring from `goal`, `elapsed` seconds later: where it is then, and how fast it moves. */
export function spring(at: number, speed: number, goal: number, { stiffness, damping }: Spring, elapsed: number): [at: number, speed: number] {
  for (let left = elapsed; left > 0; left -= TICK) {
    const step = Math.min(left, TICK);
    speed += ((goal - at) * stiffness - speed * damping) * step;
    at += speed * step;
  }
  return [at, speed];
}
