import { cn } from '@/lib/utils';

/** 文武线: the thick-and-thin rule of letterpress frames. `flip` puts the thin line on top. */
export function Rule({ flip, className }: { flip?: boolean; className?: string }) {
  return <hr className={cn('rule', flip && 'rule-flip', className)} />;
}

export function Perforation({ vertical, className }: { vertical?: boolean; className?: string }) {
  return <i aria-hidden className={cn(vertical ? 'perforation-y' : 'perforation-x', className)} />;
}
