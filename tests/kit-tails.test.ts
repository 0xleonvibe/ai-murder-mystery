// The end of a paragraph: which letters stay together on its last line. The sentences are made up; of the cases, ids only.

import { tiedLetters, withTails } from '../components/kit/tailOf.ts';
import { parseCase } from '../lib/case-engine/schema.ts';
import { caseData } from '../lib/cases/bundle.generated.ts';
import { wordless } from '../lib/cases/wordless.ts';
import { check, finish } from './support/check.ts';

console.log('Ends of paragraphs:');
for (const [what, text, tail] of [
  ['two letters', '灯一直亮着没有人看见', '看见'],
  ['a mark after them', '那时是三刻。', '三刻。'],
  ['several marks', '他一直在楼上（没有人看）。', '人看）。'],
  ['what somebody said', '他喊了一声：“救命！”', '“救命！”'],
  ['a mark between them', '他走了……没走。', '没走。'],
  ['a time before them', '钟停在20:15任何', '20:15任何'],
  ['a time at the end', '最后一次看见他是在20:15。', '在20:15。'],
  ['a number of a room', '他在203号房。', '203号房。'],
  ['a fraction', '绳子一共3.5米', '3.5米'],
  ['a key', '仓库的钥匙是A-3', '是A-3'],
  ['a foreign name', '来的是Smith先生', 'Smith先生'],
  ['a number with spaces', '来的客人共 12 人', '12 人'],
]) check(`${what}: ${tail}`, withTails(text).at(-2) === tail && withTails(text).at(-1) === '', withTails(text).join('|'));
check('every paragraph of its own', withTails('第一段完了。\n第二段也完了。').filter((_, i) => i % 2).join() === '完了。,完了。');
check('a foreign word that is too long, an emoji and a short text are left alone', ['Alexandrina先生', 'BartholomewTheSecond', '来的是BartholomewTheSecond', '你看👀', '信', ''].every(text => withTails(text).length === 1));
check('written out one by one, the letters of an end hold on to each other', tiedLetters('钟停了。灭的。').map(letter => (letter.length > 1 ? `${letter[0]}+` : letter)).join('') === '钟停了。灭+的+。');

/** Every text of a case, wherever it is. */
const textsOf = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(textsOf) : [];
/** In letters: signs of the Latin alphabet are about half as wide. */
const widthOf = (text: string) => [...text].reduce((sum, sign) => sum + (/[\x20-\x7e]/.test(sign) ? 0.55 : 1), 0);
for (const { id, file: raw } of caseData) for (const kind of ['real', 'wordless']) {
  const texts = textsOf(parseCase(kind === 'real' ? raw : wordless(raw)).file!);
  const cut = texts.filter(text => {
    const pieces = withTails(text);
    return pieces.join('') !== text || pieces.some((piece, i) => i % 2 && (/^[\p{Pe}\p{Pf}\p{Po}]/u.test(piece) || /\d$/.test(pieces[i - 1]) || widthOf(piece) > 10));
  });
  check(`${id}, ${kind}: nothing is lost, no number is cut and no end is wider than ten letters`, cut.length === 0, `${cut.length} of ${texts.length}`);
}
finish();
