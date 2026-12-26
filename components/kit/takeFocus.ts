/**
 * For a new part of the screen, which has `tabIndex={-1}`: the keyboard goes on here, if what it was on has gone or does
 * not answer any more.
 */
export function takeFocus(element: HTMLElement | null): void {
  // Nobody has done anything on this page yet: there is no place to lose, and the new one would get a frame.
  if (navigator.userActivation?.hasBeenActive === false) return;
  const { activeElement } = document;
  if (activeElement === document.body || activeElement?.closest('[inert]')) element?.focus({ preventScroll: true });
}
