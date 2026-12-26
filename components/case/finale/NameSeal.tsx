import { cn } from '@/lib/utils';

import './NameSeal.css';

/** What is cut into it. Two and three letters are filled up the way real name seals are; longer names do not fit. */
function sealText(name: string): string {
  const letters = [...name.trim()];
  if (letters.length === 2) return `${name.trim()}之印`;
  if (letters.length === 3) return `${name.trim()}印`;
  return letters.length === 4 ? letters.join('') : '侦探之印';
}

/** 名章: the impression of a detective's own seal. Read from top to bottom, from right to left. */
export function NameSeal({ name, className }: { name: string; className?: string }) {
  return (
    <span role="img" aria-label={`${name}的印`} className={cn('name-seal', className)}>
      <span aria-hidden>{[...sealText(name)].map((letter, i) => <b key={i}>{letter}</b>)}</span>
    </span>
  );
}
