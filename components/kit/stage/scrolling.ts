/** So far in from an edge a scroller may fade, see ScrollFade.css. */
export const FADE_PX = 40;

/** In which directions a finger can move an element. */
export function axesOf(element: Element): { x: boolean; y: boolean } {
  const { overflowX, overflowY } = getComputedStyle(element);
  return { x: /auto|scroll/.test(overflowX), y: /auto|scroll/.test(overflowY) };
}

/** What an element moves with: the nearest page around it that has more on it than fits. What is stuck to a page does not move. */
function pageOf(element: Element): HTMLElement | undefined {
  for (let page = element.parentElement; page; page = page.parentElement) {
    const { x, y } = axesOf(page);
    if ((x && page.scrollWidth > page.clientWidth + 1) || (y && page.scrollHeight > page.clientHeight + 1)) return page;
    if (/sticky|fixed/.test(getComputedStyle(page).position)) break;
  }
  return undefined;
}

/** How much of an element is beyond the lower edge of what can be read. */
function restOf(element: Element, page: HTMLElement): number {
  return element.getBoundingClientRect().bottom - page.getBoundingClientRect().bottom + FADE_PX;
}

type Place = 'nearest' | 'start' | 'center';

/** How far to scroll along one axis until what lies `from`–`to` is in its place between `start` and `end`. */
function wayTo(place: Place, from: number, to: number, start: number, end: number): number {
  if (place === 'center') return (from + to - start - end) / 2;
  const before = from - start - FADE_PX;
  return place === 'start' ? before : Math.min(before, Math.max(0, to - end + FADE_PX));
}

/**
 * Shows an element. `nearest` goes no further than that takes, and only to the beginning of what is larger than the page.
 * Moves nothing but the page: `scrollIntoView` would also push the stage and everything else around it.
 */
export function bringIntoView(element: Element | null, behavior: ScrollBehavior = 'instant', to: Place = 'nearest'): void {
  const page = element && pageOf(element);
  if (!page) return;
  const { x, y } = axesOf(page), inner = element.getBoundingClientRect(), outer = page.getBoundingClientRect();
  const left = x ? wayTo(to, inner.left, inner.right, outer.left, outer.right) : 0;
  const top = y ? wayTo(to, inner.top, inner.bottom, outer.top, outer.bottom) : 0;
  if (left || top) move(page, { left, top }, behavior);
}

export function isReadToTheEnd(element: HTMLElement): boolean {
  const page = pageOf(element);
  // At the very end nothing fades out any more.
  return !page || restOf(element, page) <= FADE_PX / 2 || page.scrollTop + page.clientHeight >= page.scrollHeight - 1;
}

/** Goes on to the next part of an element that is taller than the page. */
export function readOn(element: HTMLElement): void {
  const page = pageOf(element);
  if (page) move(page, { top: Math.min(restOf(element, page), page.clientHeight - 2 * FADE_PX) }, 'smooth');
}

/**
 * For the ref of whatever fills a page: the next one to take its place begins at the top. Done when it goes and not when
 * the next one comes, because that may want to begin further down.
 */
export function leaveAtTop(content: HTMLElement | null): () => void {
  const page = content?.closest('.scroll-fade');
  return () => { if (page) page.scrollTop = 0; };
}

/**
 * When something above gets lower, a page goes back by as much, so that what is being read stays where it is. WebKit does
 * that on the way to somewhere as well, or right after, and what was to be seen is out of sight again. So not before a
 * finger has taken over.
 */
function move(page: HTMLElement, by: ScrollToOptions, behavior: ScrollBehavior): void {
  const glides = behavior === 'smooth' && page.closest('.stage')?.getAttribute('data-motion') !== 'reduced';
  if (glides) {
    page.style.setProperty('overflow-anchor', 'none');
    page.addEventListener('pointerdown', takeOver, { once: true });
  }
  page.scrollBy({ ...by, behavior: glides ? 'smooth' : 'instant' });
}
const takeOver = ({ currentTarget }: Event) => (currentTarget as HTMLElement).style.removeProperty('overflow-anchor');
