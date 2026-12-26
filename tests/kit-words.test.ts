// Names in rows: which letters stay together, and how long the rows get. The names are made up; of the cases, ids only.

import { rowOf, unbroken, wordsOf } from '../components/kit/wordsOf.ts';
import { parseCase } from '../lib/case-engine/schema.ts';
import { caseData } from '../lib/cases/bundle.generated.ts';
import { wordless } from '../lib/cases/wordless.ts';
import { check, finish } from './support/check.ts';

const size = (text: string) => [...text].length;
/** Whether these letters of a name are in one piece. */
const keeps = (name: string, word: string) => wordsOf(name).some(piece => piece.includes(word));

console.log('Names in words:');
for (const [name, ...words] of [
  ['被撕掉一页的登记簿', '撕掉', '登记簿'], ['少了一颗纽扣的大衣', '纽扣', '大衣'], ['抽屉夹层里的借据', '抽屉', '夹层', '借据'], ['停住的挂钟', '停住的', '挂钟'],
  ['一张旧照片', '照片'], ['城门通行令牌', '城门', '通行', '令牌'],
]) check(`${name}: ${words.join('、')}`, words.every(word => keeps(name, word)), wordsOf(name).join('|'));
check('no row begins with a mark or ends with an opening one', ['《航海日志》残页', '蜡烛（未燃尽）', '信：没有寄出'].every(name => wordsOf(name).every(word => !/^[》）：]|[《（]$/u.test(word))));
check('a time and a number stay whole', wordsOf('9:40灯已经灭了')[0] === '9:40' && keeps('停在9:40的怀表', '9:40') && keeps('仓库钥匙A-3', 'A-3') && keeps('203号房的钥匙', '203号房'));
check('a foreign name is divided after its dot', wordsOf('安娜·彼得罗娃').join('|') === '安娜·|彼得罗娃');
const whole = (word: string) => unbroken(word).filter((_, i) => i % 2).join('|');
check('a mark stays with its letter and a code in one piece', Object.entries({ '客栈·': '栈·', '《日志》': '志》', 'WG-88': 'WG-88', '内容WG-88不会': 'WG-88', 'A-3（旧）': 'A-3|旧）', '钥匙': '' })
  .every(([word, pieces]) => whole(word) === pieces));
check('nothing to divide', wordsOf('信').join('|') === '信' && wordsOf('').length === 0);

console.log('\nRows:');
check('as short as the letters allow', rowOf('城门通行令牌', 2) === 4 && rowOf('停住的挂钟', 2) === 3 && rowOf('停住的挂钟', 1) === 5);
const fits = (name: string, rows: number) => {
  const row = rowOf(name, rows), lines = [''];
  for (const word of wordsOf(name)) if (size(lines.at(-1)! + word) > row) lines.push(word); else lines[lines.length - 1] += word;
  return lines.length <= rows && lines.every(line => size(line) <= row);
};
for (const { id, file: raw } of caseData) for (const kind of ['real', 'wordless']) {
  const { title, evidence, deductions, scenes, characters } = parseCase(kind === 'real' ? raw : wordless(raw)).file!;
  const names: [string, string][] = [
    ['title', title], ...evidence.map(({ id: one, name }): [string, string] => [one, name]), ...deductions.map(({ fact }): [string, string] => [fact.id, fact.title]),
    ...scenes.map(({ id: one, name }): [string, string] => [one, name]), ...characters.map((person): [string, string] => [person.id, person.title]),
  ];
  const wrong = names.filter(([, name]) => wordsOf(name).join('') !== name || ![1, 2, 3].every(rows => fits(name, rows)));
  check(`${id}, ${kind}: no letter is lost and every row holds its words`, wrong.length === 0, wrong.map(([one]) => one).join());
}
finish();
