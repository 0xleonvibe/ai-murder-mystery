import { numeral } from '@/lib/numerals';
import type { CaseCard, SeatedGame } from '@/types/case';

import './Facts.css';
import { progressOf } from './played';
import { DIFFICULTY } from './words';

/** The printed line under the text: how hard, how long, and how far one has got in this game. A loose sheet is told by its code. */
export function Facts({ card, game }: { card: CaseCard; game?: SeatedGame }) {
  const facts = card.loose && game ? [['房间码', game.code]] : [['难度', DIFFICULTY[card.difficulty]], ['时长', `${numeral(card.estimatedMinutes)}分`]];
  if (game) facts.push(['进度', progressOf(game)]);
  return (
    <dl className="facts">
      {facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}
