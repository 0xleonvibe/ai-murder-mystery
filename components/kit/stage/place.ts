import { axesOf, FADE_PX } from './scrolling';

/** Where a page is being read: what comes first on it, and how far from its upper left corner that begins. */
export interface Place<Item = Element> {
  item: Item;
  /** In px, or, for what begins beyond the edge, as a part of its own size. */
  left: number;
  top: number;
}

/** Nothing for a page that has not been scrolled. */
export function placeIn(page: HTMLElement): Place | 'end' | undefined {
  const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = page, { x, y } = axesOf(page);
  if (!(x && scrollLeft) && !(y && scrollTop)) return;
  if ((!x || scrollLeft + clientWidth >= scrollWidth - 1) && (!y || scrollTop + clientHeight >= scrollHeight - 1)) return 'end';
  const item = firstInSight(page);
  if (!item) return;
  const inner = item.getBoundingClientRect(), outer = page.getBoundingClientRect();
  const from = (distance: number, size: number) => (distance < 0 ? distance / size : distance);
  return { item, left: from(inner.left - outer.left, inner.width), top: from(inner.top - outer.top, inner.height) };
}

/** Scrolls until it is where it was, however large everything is by now. */
export function bringBack(place: Place | 'end', page: HTMLElement): void {
  const { x, y } = axesOf(page), { left, top } = wayBack(place, page);
  page.scrollBy({ left: x ? left : 0, top: y ? top : 0, behavior: 'instant' });
}

function wayBack(place: Place | 'end', page: HTMLElement): { left: number; top: number } {
  if (place === 'end') return { left: page.scrollWidth, top: page.scrollHeight };
  const inner = place.item.getBoundingClientRect(), outer = page.getBoundingClientRect();
  const distance = (from: number, size: number) => (from < 0 ? from * size : from);
  return { left: inner.left - outer.left - distance(place.left, inner.width), top: inner.top - outer.top - distance(place.top, inner.height) };
}

/** The first box of which more is to be seen than the fade leaves. Of one that is larger than the page, a box inside it. */
function firstInSight(page: HTMLElement): Element | undefined {
  const { left, top, width, height } = page.getBoundingClientRect();
  const isInSight = (piece: Element) => {
    const box = piece.getBoundingClientRect();
    return box.height > 0 && box.right > left + FADE_PX && box.bottom > top + FADE_PX && !piece.matches('[aria-hidden]') && getComputedStyle(piece).display !== 'inline';
  };
  let first: Element | undefined, next: Element | undefined = page;
  while (next) {
    next = [...next.children].find(isInSight);
    first = next ?? first;
    const box = next?.getBoundingClientRect();
    if (box && box.width <= width && box.height <= height) break;
  }
  return first;
}
