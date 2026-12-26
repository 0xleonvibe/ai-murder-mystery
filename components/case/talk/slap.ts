import { feedback } from '@/components/kit';

export interface Slap {
  /** The card lies on what it was thrown at. */
  landed: Promise<void>;
  /** Pushed back to where it came from. */
  back: () => Promise<void>;
  /** Puts everything back in order, wherever the card is. */
  end: () => void;
}

const LANDS_MS = 280, BACK_MS = 440;

/**
 * Takes the drawn card out of its tray and slaps it onto something. The tray cuts off whatever sticks out of it, so a
 * copy makes the way.
 */
export function slap(card: HTMLElement, onto: HTMLElement, still: boolean): Slap {
  const tray = card.closest<HTMLElement>('.tray')!;
  const from = card.getBoundingClientRect(), to = onto.getBoundingClientRect(), within = tray.getBoundingClientRect();
  const copy = card.cloneNode(true) as HTMLElement;
  copy.inert = true;
  Object.assign(copy.style, {
    position: 'absolute', zIndex: '3', left: `${from.left - within.left}px`, top: `${from.top - within.top}px`, width: `${from.width}px`, transform: 'none',
  });
  tray.append(copy);
  card.style.visibility = 'hidden';

  const x = to.left + to.width / 2 - from.left - from.width / 2, y = to.top + to.height / 2 - from.top - from.height / 2;
  const there = `translate(${x}px, ${y}px) rotate(-7deg)`;
  const move = (steps: Keyframe[], duration: number) => copy.animate(steps, { duration: still ? 0 : duration, fill: 'forwards' }).finished;
  const end = () => {
    copy.remove();
    card.style.visibility = '';
  };
  return {
    landed: move([
      { transform: 'none', easing: 'cubic-bezier(.3, 0, .6, 1)' },
      { transform: `translate(${x * 0.1}px, ${y * 0.1 + 14}px) scale(1.06)`, offset: 0.28, easing: 'cubic-bezier(.62, .02, .94, .48)' },
      { transform: there },
    ], LANDS_MS).then(() => feedback('present', 'heavy')),
    async back() {
      await move([
        { transform: there, easing: 'cubic-bezier(.2, .7, .3, 1)' },
        { transform: `translate(${-x * 0.04}px, ${y * 0.04 + 10}px) rotate(5deg)`, offset: 0.66, easing: 'ease-out' },
        { transform: 'none' },
      ], BACK_MS);
      end();
    },
    end,
  };
}
