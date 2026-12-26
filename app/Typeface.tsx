import { preload } from 'react-dom';

import fonts from '@/data/assets/fonts.json';
import { TYPEFACE } from '@/lib/typeface';

/**
 * Tells the browser about a part of the typeface, `interface` or a case, and has it fetch at once what the first screens
 * need. The files of two cases have letters in common, so those of a case are only known while its room is open.
 */
export function Typeface({ of }: { of: string }) {
  const faces = fonts.faces.filter(face => face.of === of);
  for (const { src, late } of faces) if (!late) preload(src, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  return <style>{faces.map(({ src, range }) => `@font-face{font-family:"${TYPEFACE}";font-weight:200 900;font-display:block;src:url(${src}) format("woff2");unicode-range:${range}}`).join('')}</style>;
}
