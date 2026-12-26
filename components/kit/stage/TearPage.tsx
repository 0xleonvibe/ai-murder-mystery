import { numeral } from '@/lib/numerals';

import { useTheme } from '../theme';
import { OATH, pictureOf, themed } from './tearScene';

interface TearPageProps {
  statement: string;
  breaks?: number;
  /** The two pieces of it, with threads between them. */
  torn: boolean;
  /** The page they come from, on top of them. */
  whole: boolean;
  /** It stays in one piece: the red pencil has to do. */
  struck: boolean;
}

const THREADS = [1, 2, 3];

/** A page of the record: what was said, the oath below it, and the margin it is sewn in by. */
export function TearPage({ statement, breaks, torn, whole, struck }: TearPageProps) {
  const theme = useTheme();
  const words = { statement, breaks };
  return (
    <div className="tear-page">
      {torn && (
        <>
          <Piece part="down" {...words} />
          <Piece part="up" struck {...words} />
          {THREADS.map(n => <i key={n} className="tear-thread tear-cord" data-n={n} style={{ borderImageSource: `url(${themed(theme, 'taut')})` }} />)}
        </>
      )}
      {whole && <Piece part="whole" struck={struck} {...words} />}
    </div>
  );
}

interface PieceProps {
  part: 'whole' | 'up' | 'down';
  statement: string;
  breaks?: number;
  struck?: boolean;
}

/** The page, or what is left of it on one side of the tear. The printing is the same on all of them. */
function Piece({ part, statement, breaks, struck }: PieceProps) {
  const theme = useTheme();
  return (
    <div className="tear-piece" data-part={part}>
      {part !== 'whole' && <i className="tear-cast" />}
      <div className="tear-skin">
        <i className="tear-margin" />
        <div className="tear-print">
          {part !== 'down' && (
            <>
              {breaks && <p className="tear-count">第{numeral(breaks)}次拆穿</p>}
              <div className="tear-lie"><p><b>答</b><span className={struck ? 'struck' : undefined}>{statement}</span></p></div>
            </>
          )}
          <i className="tear-rule" />
          <p className="tear-oath woodtype">{OATH.map(half => <span key={half}>{half}</span>)}</p>
        </div>
      </div>
      {part !== 'whole' && <i className="tear-core" />}
      {part === 'whole'
        ? THREADS.map(n => <i key={n} className="tear-thread stitch" data-n={n}><b /></i>)
        : [2, 3].map(n => <i key={n} className="tear-thread tear-end" data-n={n} style={pictureOf(theme, `snap-${part === 'up' ? 4 - n : 6 - n}`)} />)}
    </div>
  );
}
