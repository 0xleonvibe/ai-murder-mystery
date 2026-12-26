import { Fragment, type CSSProperties } from 'react';

import { cn } from '@/lib/utils';

import { Paper } from './Paper';
import { Tied } from './Tied';
import { Words } from './Words';
import { rowOf } from './wordsOf';

interface SlipProps {
  title: string;
  sub?: string;
  /** Written from top to bottom, the way it is pasted on a thread-bound volume. */
  vertical?: boolean;
  /** `large` is for the title of a case, set in wood type; `caption` goes below a photograph, and on a phone two of them stand side by side. */
  size?: 'small' | 'caption' | 'large';
  /** Set it when the title is a heading of the page. */
  level?: 1 | 2 | 3;
  className?: string;
}

const LETTERS_PER_COLUMN = 8;

/** 题签: names a case, a place or a person. Long names are set smaller first and then continue in another column. */
export function Slip({ title, sub, vertical, size = 'small', level, className }: SlipProps) {
  const Title = level ? (`h${level}` as const) : 'span';
  // Nobody prints a colon from top to bottom: what follows it begins the next column.
  const lines = vertical ? title.split('：') : [title];
  const columnsOf = (line: string) => Math.max(1, Math.ceil([...line].length / LETTERS_PER_COLUMN));
  const style = {
    '--letters': Math.max(...lines.map(line => rowOf(line, columnsOf(line)))),
    '--columns': lines.reduce((sum, line) => sum + columnsOf(line), 0),
    '--sub': [...sub ?? ''].length,
    ...(size !== 'large' && { '--cut': cutFor(title, vertical) }),
  } as CSSProperties;
  return (
    <Paper cut="slip" className={cn('slip', className)} data-vertical={vertical || undefined} data-size={size} style={style}>
      <span className="slip-type">
        <Title className={cn('slip-title', size === 'large' && 'woodtype')}>
          {lines.map((line, i) => <Fragment key={line}>{i > 0 && <br />}<Words text={line} /></Fragment>)}
        </Title>
        {sub && <span className="slip-sub"><Tied text={sub} /></span>}
      </span>
    </Paper>
  );
}

/** Small ones hang side by side, and no two pieces of paper are torn alike. */
function cutFor(title: string, vertical = false): string {
  const sum = [...title].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return `var(--cut-slip-${vertical ? 'down' : 'across'}-${(sum % 3) + 1})`;
}
