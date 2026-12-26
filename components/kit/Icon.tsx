import { cn } from '@/lib/utils';

import CUTS from './icons.json';

export type IconName = 'settings' | keyof typeof CUTS;

/** Small icons, cut into brass with a burin or, on paper, printed from the same block. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn('icon', className)}>
      {name === 'settings' ? <Thumbscrew /> : (
        <>
          <path className="icon-lip" d={CUTS[name]} transform="translate(0 .8)" />
          <path className="icon-shade" d={CUTS[name]} transform="translate(0 -.7)" />
          <path d={CUTS[name]} />
        </>
      )}
    </svg>
  );
}

/** The one icon that is an object: a knurled brass screw with a slot. */
function Thumbscrew() {
  return (
    <>
      <circle cx="12" cy="13" r="11" fill="#000" opacity=".5" />
      <circle cx="12" cy="12" r="10.2" fill="none" stroke="#c8a35f" strokeWidth="2.9" strokeDasharray="2.65 1.355" />
      <circle cx="12" cy="12" r="9.1" fill="#a87d3d" />
      <circle cx="12" cy="11.5" r="8.2" fill="#dcbb78" />
      <circle cx="12" cy="12.4" r="7.5" fill="#b88d49" />
      <path d="M4.9 10.7h14.2v2.6H4.9z" transform="rotate(-32 12 12)" fill="#241708" />
      <path d="M4.9 13.3h14.2v.7H4.9z" transform="rotate(-32 12 12)" fill="#f1dba4" opacity=".7" />
    </>
  );
}
