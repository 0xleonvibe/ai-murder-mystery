/** How many things lie on top of an element. */
const covers = new WeakMap<Element, number>();

/**
 * Puts what is underneath out of reach, of the keyboard and of screen readers as well. Things may lie on top of each
 * other and go in any order: an element is free again when the last one has gone. Returns the way back.
 */
export function cover(elements: Iterable<Element>): () => void {
  // Whatever is inert for a reason of its own stays that way.
  const covered = Array.from(elements)
    .filter((element): element is HTMLElement => element instanceof HTMLElement && (covers.has(element) || !element.inert));
  for (const element of covered) {
    covers.set(element, (covers.get(element) ?? 0) + 1);
    element.inert = true;
  }
  return () => {
    for (const element of covered) {
      const left = covers.get(element)! - 1;
      if (left) covers.set(element, left);
      else covers.delete(element);
      element.inert = left > 0;
    }
  };
}
