// Which volume of the shelf is in hand. Whoever is in a room has its case in hand as well: that is where they find the
// shelf when they come back, even if the page was loaded again in the meantime.

import { create } from 'zustand';

export const useInHand = create<{ id: string | null }>(() => ({ id: null }));

export function takeInHand(id: string): void {
  useInHand.setState({ id });
}
