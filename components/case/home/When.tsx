import { Words } from '@/components/kit';
import type { CaseCard } from '@/types/case';

import './When.css';

/** When and where: side by side, or one above the other where both do not fit on a line. */
export function When({ era, place }: Pick<CaseCard, 'era' | 'place'>) {
  return <p className="printed when"><Words text={era} /><Words text={place} /></p>;
}
