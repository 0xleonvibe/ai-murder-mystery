// How a player gets hold of a thing on the desk: with one finger, or with the keyboard. What it does then is decided in
// handling.ts. All places and ways are in px of the page.

/** What can be done to it. */
export interface Hold {
  /** A finger has come down on it. false: there is nothing there yet. */
  grasp: (x: number, y: number) => boolean;
  /** From now on the player moves it. Once for every drag. */
  begin: () => void;
  drag: (dx: number, dy: number) => void;
  /** The finger is gone, and it would have gone on so far. */
  release: (dx: number, dy: number) => void;
  tapTwice: (x: number, y: number) => void;
  /** An arrow key: -1, 0 or 1 each way. */
  step: (dx: number, dy: number) => void;
  /** Enter or space. */
  press: () => void;
}

const SLOP_PX = 7;
const DOUBLE_TAP = { ms: 330, px: 36 };
/** Seconds of its own movement that a turn carries on after the finger has let go, unless it had come to rest before that. */
const CARRY = 0.12, REST_MS = 60;

/** `above`: what lies on the thing. A finger there is not meant for the thing: it scrolls a note. */
export function followFinger(surface: HTMLElement, above: HTMLElement, hold: Hold, signal: AbortSignal): void {
  let drag: { id: number; x: number; y: number; at: number; moved: boolean; flow: [x: number, y: number] } | undefined;
  let tapped = { at: 0, x: 0, y: 0 };

  surface.addEventListener('pointerdown', ({ isPrimary, button, target, pointerId: id, clientX: x, clientY: y, timeStamp: at }) => {
    if (!isPrimary || button !== 0 || above.contains(target as Node) || !hold.grasp(x, y)) return;
    drag = { id, x, y, at, moved: false, flow: [0, 0] };
  }, { signal });

  window.addEventListener('pointermove', ({ pointerId, clientX: x, clientY: y, timeStamp: at }) => {
    if (pointerId !== drag?.id) return;
    const dx = x - drag.x, dy = y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < SLOP_PX) return;
    if (!drag.moved) hold.begin();
    const seconds = Math.max(0.004, (at - drag.at) / 1000);
    drag = { ...drag, x, y, at, moved: true, flow: [dx / seconds, dy / seconds] };
    hold.drag(dx, dy);
  }, { capture: true, signal });

  const release = ({ type, target, pointerId, clientX: x, clientY: y, timeStamp: at }: PointerEvent) => {
    if (pointerId !== drag?.id) return;
    const { moved, flow, at: before } = drag, carry = at - before < REST_MS ? CARRY : 0;
    drag = undefined;
    hold.release(flow[0] * carry, flow[1] * carry);
    // A ring on it is a button of its own.
    if (moved || type !== 'pointerup' || (target as Element).closest?.('button')) return;
    const isSecond = at - tapped.at < DOUBLE_TAP.ms && Math.hypot(x - tapped.x, y - tapped.y) < DOUBLE_TAP.px;
    tapped = { at: isSecond ? 0 : at, x, y };
    if (isSecond) hold.tapTwice(x, y);
  };
  window.addEventListener('pointerup', release, { capture: true, signal });
  window.addEventListener('pointercancel', release, { capture: true, signal });
}

const ARROWS: Record<string, [dx: number, dy: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function followKeys(surface: HTMLElement, hold: Hold, signal: AbortSignal): void {
  surface.addEventListener('keydown', event => {
    const way = ARROWS[event.key];
    if (event.target !== surface || (!way && event.key !== 'Enter' && event.key !== ' ')) return;
    if (way) hold.step(...way);
    else hold.press();
    event.preventDefault();
  }, { signal });
}
