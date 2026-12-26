// The copies of the real cases for people who must not know the story: nothing of the words gets through, everything
// else is as it was. Prints ids only.

import type { CaseFile } from '@/types/case';

import { caseData } from '../lib/cases/bundle.generated.ts';
import { wordless } from '../lib/cases/wordless.ts';
import { parseCase } from '../lib/case-engine/schema.ts';
import { solveCase } from '../lib/case-engine/solver.ts';
import { check, finish } from './support/check.ts';

const played = (raw: unknown): string => JSON.stringify(solveCase(parseCase(raw).file!));
const allDiffer = (options: { text: string }[]): boolean => new Set(options.map(({ text }) => text)).size === options.length;

console.log('Cases without their words:');
check('names say which one they are', wordless([{ name: '某某' }, { name: '某某某' }]).map(person => person.name).join() === '示甲,示例乙');
check('punctuation, line breaks and ids stay', wordless('一二三，四五六七八九。\n十，1934年9:40。').replace(/\p{Script=Han}/gu, '字') === '字字字，字字字字字字。\n字，8888字0:15。' && wordless('ch_a1') === 'ch_a1');

for (const { id, file } of caseData) {
  const copy = JSON.stringify(wordless(file)), raw = JSON.stringify(file);
  // The same case with one and the same character everywhere gives the same copy, so the characters do not matter.
  check(`${id}: no word gets through`, copy === JSON.stringify(wordless(JSON.parse(raw.replace(/\p{Script=Han}/gu, '一')))));
  check(`${id}: every text is as long as before`, copy.length === raw.length);
  check(`${id}: plays the same`, played(wordless(file)) === played(file));
  const { deductions, solution } = wordless(file as CaseFile);
  check(`${id}: answers can be told apart`, [...deductions.map(({ options }) => options), solution.methods, solution.motives].every(allDiffer));
}
finish();
