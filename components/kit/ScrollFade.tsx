'use client';

import { useEffect, useRef, type ComponentProps, type RefObject } from 'react';

import { cn } from '@/lib/utils';

import { useKeptPlace } from './stage/useKeptPlace';

type Axis = 'x' | 'y';

interface ScrollFadeProps extends Omit<ComponentProps<'div'>, 'ref'> {
  axis?: Axis;
  /** Gets the contents ready for another size, before what was in sight is brought back. */
  arrange?: (page: HTMLElement) => void;
}

/**
 * A scroller that fades at an edge as long as there is more beyond it. Below that is printed as well, for where the edge
 * falls between two paragraphs. When it gets another size, what was being read stays in sight.
 */
export function ScrollFade({ axis = 'y', arrange, className, ...rest }: ScrollFadeProps) {
  const scroller = useRef<HTMLDivElement>(null);
  useEdges(scroller, axis);
  useKeptPlace(scroller, arrange);
  return <div ref={scroller} className={cn('scroll-fade', className)} data-axis={axis} {...rest} />;
}

/** Nobody misses less than this. */
const LEAST_PX = 4;

/**
 * Says beyond which edges there is more: `data-before`, `data-after`. Written straight to the element: it changes while a
 * finger is scrolling, and nothing else depends on it.
 */
function useEdges(scroller: RefObject<HTMLElement | null>, axis: Axis): void {
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const update = () => {
      const [at, view] = axis === 'x' ? [element.scrollLeft, element.clientWidth] : [element.scrollTop, element.clientHeight];
      element.toggleAttribute('data-before', at > LEAST_PX);
      element.toggleAttribute('data-after', at + view < endOf(element, axis) - LEAST_PX);
    };
    const sizes = new ResizeObserver(() => {
      // What is `sticky` keeps to the contents, and the mark belongs on the edge.
      if (axis === 'y') element.style.setProperty('--foot', getComputedStyle(element).paddingBottom);
      update();
    });
    sizes.observe(element);
    for (const child of element.children) sizes.observe(child);
    const contents = new MutationObserver(() => {
      for (const child of element.children) sizes.observe(child);
      update();
    });
    contents.observe(element, { childList: true });
    element.addEventListener('scroll', update, { passive: true });
    return () => {
      sizes.disconnect();
      contents.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, [scroller, axis]);
}

/**
 * Where the last of the contents ends. `scrollHeight` would also count what is still on its way in from below, and the
 * empty margin of a page.
 */
function endOf(element: HTMLElement, axis: Axis): number {
  if (!element.childElementCount) return axis === 'x' ? element.scrollWidth : element.scrollHeight;
  let end = 0;
  for (const child of element.children as HTMLCollectionOf<HTMLElement>) {
    const inside = child.offsetParent === element;
    end = Math.max(end, axis === 'x'
      ? child.offsetLeft + child.offsetWidth - (inside ? 0 : element.offsetLeft)
      : child.offsetTop + child.offsetHeight - (inside ? 0 : element.offsetTop));
  }
  return end;
}
