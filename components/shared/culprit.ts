import type { ThemeKey } from '@/types/case';

/** How the one who did it is spoken of, before and after there is a name. */
interface CulpritWords {
  /** Printed on a form in front of the name. */
  label: string;
  question: string;
  /** What the others are doing during the duel, for somebody at the door. */
  duelling: string;
  /** The same for somebody who has just come in. */
  accused: string;
}

const MURDERER: CulpritWords = { label: '凶手', question: '凶手是谁？', duelling: '正在和凶手当面对质', accused: '已经指认了凶手，正在当面对决。' };
/** Nobody has been killed in the tutorial. */
const SOMEBODY: CulpritWords = { label: '是谁', question: '是谁做的？', duelling: '正在当面对质', accused: '已经指认了人，正在当面对决。' };

export const culpritWords = (theme: ThemeKey): CulpritWords => (theme === 'tutorial' ? SOMEBODY : MURDERER);
