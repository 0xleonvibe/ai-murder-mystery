// Numbers as the papers of the game have them, in Chinese characters. Up to 999.

const DIGITS = '零一二三四五六七八九十百';
/** On documents that must not be altered. */
const FORMAL = '零壹贰叁肆伍陆柒捌玖拾佰';

/** On its own, or after 第: 「第二次」「二十一」. */
export function numeral(n: number): string {
  const hundreds = Math.floor(n / 100), tens = Math.floor(n / 10) % 10, ones = n % 10;
  const parts = [
    hundreds && `${DIGITS[hundreds]}百`,
    tens ? `${DIGITS[tens]}十` : hundreds && ones && '零',
    (ones || n === 0) && DIGITS[ones],
  ];
  // Ten to nineteen go without the 一 that they have within a larger number: 十五, 一百一十五.
  return parts.filter(Boolean).join('').replace(/^一十/, '十');
}

/** In front of a measure word, where two is 两: 「两张」「两个人」. */
export const countOf = (n: number): string => (n === 2 ? '两' : numeral(n));

/** 壹, 贰, 叁. */
export const formalNumeral = (n: number): string => [...numeral(n)].map(digit => FORMAL[DIGITS.indexOf(digit)]).join('');
