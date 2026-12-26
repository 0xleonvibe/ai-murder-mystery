import { useEffect } from 'react';

/**
 * The control that had the focus often leaves with its page, or with a card that was read to the end. The keyboard and
 * the screen reader are then nowhere, and the next Tab ends in the address bar of Safari. `element` takes the focus
 * instead, as soon as nothing covers it any more.
 */
export function useKeptFocus(element: HTMLElement | null): void {
  useEffect(() => {
    if (!element) return;
    let last: Node | null = null;
    const remember = ({ target }: FocusEvent) => { last = target as Node; };
    const keep = () => { if (last && !last.isConnected && document.activeElement === document.body) focusOnce(element); };
    const changes = new MutationObserver(keep);
    changes.observe(document.body, { subtree: true, childList: true, attributeFilter: ['inert'] });
    document.addEventListener('focusin', remember);
    return () => {
      changes.disconnect();
      document.removeEventListener('focusin', remember);
    };
  }, [element]);
}

/** Focusable for good, it would take the focus from a text field at every tap beside it, and the keyboard with it. */
function focusOnce(element: HTMLElement): void {
  element.tabIndex = -1;
  element.focus({ preventScroll: true });
  if (document.activeElement === element) element.addEventListener('blur', () => element.removeAttribute('tabindex'), { once: true });
  else element.removeAttribute('tabindex');
}
