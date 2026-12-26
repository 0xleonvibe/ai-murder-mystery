import { cn } from '@/lib/utils';

/** 四眼订法: a thread down the right edge of what it is put into, and four turns round it. As wide as `--spine`. */
export function Spine({ className }: { className?: string }) {
  return <i aria-hidden className={cn('spine', className)}><b /><b /><b /><b /></i>;
}
