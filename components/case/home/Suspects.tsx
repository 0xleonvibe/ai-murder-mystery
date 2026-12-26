import type { CSSProperties } from 'react';

import { Portrait, Rule } from '@/components/kit';
import type { CaseCard } from '@/types/case';

/** 涉案人员: everybody's photograph, in a row or one below the other. */
export function Suspects({ suspects }: { suspects: CaseCard['suspects'] }) {
  return (
    <section aria-labelledby="involved" className="involved" style={{ '--people': suspects.length } as CSSProperties}>
      <h3 id="involved" className="printed compact:sr-only">涉案人员</h3>
      <Rule className="mt-2 short:hidden tall:hidden" />
      <ul className="suspects">
        {suspects.map(({ id, name, title, portrait }) => (
          <li key={id}>
            <Portrait sprites={portrait && { neutral: portrait }} initial={[...name][0]} className="suspect-photo" />
            <b>{name}</b>
            <span className="suspect-title">{title}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
