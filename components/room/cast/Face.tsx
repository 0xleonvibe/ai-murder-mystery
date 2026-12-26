import { Portrait } from '@/components/kit';
import type { Person } from '@/lib/client/classic/cast';
import { cn } from '@/lib/utils';

import './cast.css';

/** A small print of somebody's face, or the first letter of the name in wood type. */
export function Face({ person: { name, portrait }, className }: { person: Pick<Person, 'name' | 'portrait'>; className?: string }) {
  return <Portrait sprites={portrait && { neutral: portrait }} initial={[...name][0]} className={cn('classic-face', className)} />;
}
