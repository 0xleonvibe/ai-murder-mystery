/** Runs in the page: why a player cannot see an element as a whole. It may lie at an angle, so its corners are no measure. */
export function hiddenBy(selector: string): string | undefined {
  const element = document.querySelector(selector);
  if (!element) return 'missing';
  const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
  if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return `off the screen: ${[left, top, right, bottom].map(Math.round).join()}`;
  const isCovered = [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.2], [0.5, 0.8]].some(([x, y]) => !element.contains(document.elementFromPoint(left + width * x, top + height * y)));
  return isCovered ? 'covered' : undefined;
}
