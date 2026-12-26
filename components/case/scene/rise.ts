import { audio } from '@/lib/client/audio';
import { haptic } from '@/lib/client/haptics';

const RISE_MS = 600;
/** The low note comes 0.3 s after the beginning of the sound. It belongs to the moment the tag comes down. */
const SOUND_MS = 170, LANDS_MS = 470;

/** Parts of the whole: it leaves the picture, turns over on the way, hangs over its place, comes down. */
const LEAVES = 0.18, TURNS_FROM = 0.16, TURNS_TO = 0.7, ARRIVES = 0.74;

interface RiseParts {
  tag: HTMLElement;
  /** Its blank side, put exactly over the front. */
  back: HTMLElement;
  from: HTMLElement;
}

/** A tag comes up from the place it was found in, blank side first, and turns over. Returns what stops it. */
export function rise({ tag, back, from }: RiseParts): () => void {
  const start = middleOf(from), end = middleOf(tag), dx = start.x - end.x, dy = start.y - end.y;
  const lean = dx > 0 ? 1 : -1;
  const way = (part: number, lift: number) => `${dx * part}px ${dy * part - lift}px`;
  const turn = (roll: number, over: number) => `rotate(${lean * roll}deg) perspective(1300px) rotateY(${over}deg)`;

  // Way, size and turn are properties of their own, so each of them keeps its own time.
  const steps = { offset: [0, LEAVES, ARRIVES, 1], easing: ['cubic-bezier(.2, .6, .4, 1)', 'cubic-bezier(.5, 0, .3, 1)', 'cubic-bezier(.5, 0, .8, .6)', 'linear'] };
  const moves = [
    tag.animate({ translate: [way(1, 0), way(0.93, 34), way(0.05, 20), way(0, 0)], ...steps }, RISE_MS),
    tag.animate({ scale: [0.05, 0.17, 1.05, 1], ...steps }, RISE_MS),
    tag.animate({ transform: [turn(30, 180), turn(22, 180), turn(-2.4, 0), turn(0, 0)], offset: [0, TURNS_FROM, TURNS_TO, 1], easing: ['linear', 'ease-in-out', 'ease-in-out', 'linear'] }, RISE_MS),
    tag.animate({ opacity: [0, 1, 1], offset: [0, 0.1, 1] }, RISE_MS),
    // Edge on, halfway through the turn, one side takes the place of the other.
    back.animate({ opacity: [1, 0], easing: 'steps(1, jump-end)' }, RISE_MS * (TURNS_FROM + TURNS_TO) / 2),
  ];
  const sound = setTimeout(() => audio.play('evidence'), SOUND_MS);
  const landing = setTimeout(() => haptic('success'), LANDS_MS);
  return () => {
    for (const move of moves) move.cancel();
    clearTimeout(sound);
    clearTimeout(landing);
  };
}

function middleOf(element: Element): { x: number; y: number } {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}
