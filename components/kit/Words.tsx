import { Fragment } from 'react';

import { unbroken, wordsOf } from './wordsOf';

/**
 * A name of which no row ends within a word. In a place too narrow for a whole word it is divided like any other text, so
 * it never sticks out.
 */
export function Words({ text }: { text: string }) {
  return (
    <span className="break-keep wrap-anywhere">
      {wordsOf(text).map((word, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {unbroken(word).map((part, at) => (at % 2 ? <span key={at} className="whitespace-nowrap">{part}</span> : part))}
        </Fragment>
      ))}
    </span>
  );
}
