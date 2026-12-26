import { Photo, Rule, Tied, Words } from '@/components/kit';
import { cn } from '@/lib/utils';
import type { CaseCard } from '@/types/case';

import { Blurb } from './Blurb';
import { Facts } from './Facts';
import { PlayedGames } from './PlayedGames';
import { When } from './When';

/** Longer names are set smaller, so that they leave room for what follows. */
const LONG_NAME = 9;

/** When and where, and the name of the case. */
export function Heading({ era, place, title, subtitle, className }: Pick<CaseCard, 'era' | 'place' | 'title' | 'subtitle'> & { className?: string }) {
  return (
    <header className={cn('book-head', className)}>
      <When era={era} place={place} />
      <Rule className="my-2" />
      <h2 className={cn('book-title', title.length > LONG_NAME ? 'text-head' : 'text-title')}><span className="woodtype"><Words text={title} /></span></h2>
      <p className="book-subtitle"><Tied text={subtitle} /></p>
    </header>
  );
}

/** 简介: what somebody may know who has not begun yet, and the ways back for somebody who has. */
export function Introduction({ card }: { card: CaseCard }) {
  return (
    <>
      <Heading {...card} />
      {card.games && <PlayedGames games={card.games} />}
      {card.keyart && <Photo asset={card.keyart} tone="print" small className="book-plate" />}
      <div className="book-story"><Blurb text={card.blurb} /><Facts card={card} /></div>
    </>
  );
}
