// What a suspect tells the others, apart from the script, which is for their own eyes.

import type { Character, CharacterTestimony } from '@/types/game';

const PARTS: { part: keyof CharacterTestimony; title: string }[] = [
  { part: 'open', title: '下面这些不算秘密，别人问起时可以照实说' },
  { part: 'claimed', title: '你会对别人这样说，但并不完全属实' },
  { part: 'admitted', title: '谎话被当面拆穿之后，你才会说' },
];

/** The parts that have something in them. */
export function testimonyOf({ testimony }: Character): { title: string; lines: string[] }[] {
  return PARTS.map(({ part, title }) => ({ title, lines: testimony?.[part] ?? [] })).filter(({ lines }) => lines.length > 0);
}
