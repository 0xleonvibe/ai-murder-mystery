// lib/numerals.ts: numbers in Chinese characters. Run: node --experimental-strip-types tests/numerals.test.ts

import { countOf, formalNumeral, numeral } from '../lib/numerals.ts';
import { check, finish } from './support/check.ts';

const written = (...numbers: number[]) => numbers.map(numeral).join();

check('one digit', written(0, 1, 2, 9) === '零,一,二,九', written(0, 1, 2, 9));
check('ten to nineteen begin with ten', written(10, 11, 19) === '十,十一,十九', written(10, 11, 19));
check('tens', written(20, 45, 90) === '二十,四十五,九十', written(20, 45, 90));
check('hundreds', written(100, 120, 345, 999) === '一百,一百二十,三百四十五,九百九十九', written(100, 120, 345, 999));
check('a gap is said, and so is the one of eleven after a hundred', written(105, 110, 115) === '一百零五,一百一十,一百一十五', written(105, 110, 115));
check('two of something', [1, 2, 3, 12].map(countOf).join() === '一,两,三,十二');
check('formal', [1, 2, 10, 12, 20].map(formalNumeral).join() === '壹,贰,拾,拾贰,贰拾', [1, 2, 10, 12, 20].map(formalNumeral).join());

finish();
