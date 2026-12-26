/** Moves an element to the middle of whatever scrolls it. `scrollIntoView` would push the whole stage around as well. */
export function centre(element: Element | null, behavior?: ScrollBehavior): void {
  let page = element?.parentElement;
  while (page && !scrolls(page)) page = page.parentElement;
  if (!element || !page) return;
  const inner = element.getBoundingClientRect();
  const outer = page.getBoundingClientRect();
  page.scrollBy({
    left: inner.left + inner.width / 2 - outer.left - outer.width / 2,
    top: inner.top + inner.height / 2 - outer.top - outer.height / 2,
    behavior,
  });
}

function scrolls(page: HTMLElement): boolean {
  return (page.scrollHeight > page.clientHeight || page.scrollWidth > page.clientWidth) && getComputedStyle(page).overflow.includes('auto');
}
