import type { Ref } from 'react';

import { cn } from '@/lib/utils';

/** A brass tack: holds a photograph to a sheet, or gives a <Cord> something to be tied to. */
export function Pin({ ref, className }: { ref?: Ref<HTMLElement>; className?: string }) {
  return <i ref={ref} aria-hidden className={cn('pin', className)} />;
}
