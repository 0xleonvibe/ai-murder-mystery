import type { ReactNode } from 'react';

import { Rule } from '@/components/kit';

/** The printed head of a page of the file. `children` stand at its right end. */
export function PageHead({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <header className="dossier-head">
      <h2 className="woodtype">{title}</h2>
      {note && <p>{note}</p>}
      {children}
      <Rule flip />
    </header>
  );
}
