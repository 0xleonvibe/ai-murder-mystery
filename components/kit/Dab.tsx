import { cn } from '@/lib/utils';

/** A dab of cinnabar in the upper right corner: something new. */
export function Dab({ className }: { className?: string }) {
  return <span className={cn('dab', className)}><span className="sr-only">有新内容</span></span>;
}
