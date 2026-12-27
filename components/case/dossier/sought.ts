import { bringIntoView } from '@/components/kit';

/** For the ref of what a page was opened for. */
export const sought = (element: Element | null): void => bringIntoView(element, 'instant', 'center');
