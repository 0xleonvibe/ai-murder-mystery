/** So far from the edge a light on it is seen as one. */
const CLEAR_PX = 34;

interface View {
  /** What the navigation covers on the left, in px. */
  left: number;
  /** Of the picture and of the screen. */
  width: number;
  screen: number;
}

/**
 * How far a picture is scrolled before anybody has moved it. `from` and `to` are the first and the last thing to find,
 * in percent across it: both are in sight if there is room for them, and nothing rests behind the navigation, where
 * nobody would look for it.
 */
export function restInSight(rest: number, [from, to]: readonly [from: number, to: number], { left, width, screen }: View): number {
  const least = left + (to / 100) * width + CLEAR_PX - screen, most = (from / 100) * width - CLEAR_PX;
  if (least <= most) return Math.min(most, Math.max(least, rest));
  return left ? Math.min(most, rest) : rest;
}
