'use client';

import { useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';

import { cn } from '@/lib/utils';
import type { CardKind, CardView, Id, ImageAsset } from '@/types/case';

import { CardFace } from './CardFace';
import { feedback } from './feedback';
import { ScrollFade } from './ScrollFade';
import { bringBack, placeIn, type Place } from './stage/place';
import { axesOf, bringIntoView } from './stage/scrolling';

interface CardTrayProps {
  /** Of every kind, in the order they were found. The tray has the latest in front. */
  cards: readonly CardView[];
  selected: readonly Id[];
  onSelect: (selected: Id[]) => void;
  /** How many cards the move takes. With 1, picking another card swaps them. */
  max?: number;
  /** What lies somewhere else now: `true` is what is selected. It leaves a dark place in the tray, instead of being drawn. */
  away?: boolean | readonly Id[];
  /** Stands upright beside something else and fills the height it is given: rows of cards one below the other. */
  wall?: boolean;
  /** Shows a key per kind of card and, in a large hand, one per person who has said something. */
  filters?: boolean;
  /** The name under which the tray remembers what it showed and where, until the page is loaded again or there is a new card. */
  memory?: string;
  /** Pictures by evidence id: `CaseView.assets.evidence`. */
  assets?: Readonly<Record<Id, ImageAsset>>;
  /** Cards already tried here. */
  used?: readonly Id[];
  /** Not looked at yet. They come before all others. */
  fresh?: readonly Id[];
}

/** What the tray shows: everything, one kind of card, or what one person has said. */
type Choice = 'all' | CardKind | `said by ${string}`;
const saidBy = (name: string): Choice => `said by ${name}`;

const KEYS: { choice: Choice; label: string }[] = [
  { choice: 'all', label: '全部' },
  { choice: 'evidence', label: '证物' },
  { choice: 'statement', label: '证词' },
  { choice: 'fact', label: '结论' },
];
const KINDS: CardKind[] = ['evidence', 'statement', 'fact'];

const isIn = (choice: Choice) => ({ kind, brief }: CardView): boolean =>
  choice === 'all' || kind === choice || (kind === 'statement' && choice === saidBy(brief));

/** With so many statements in the hand, those of one person can be picked out. */
const MANY = 7;

interface Memory {
  choice: Choice;
  /** Where each choice has been scrolled to. */
  places: Map<Choice, Place<Id | undefined> | 'end'>;
  /** The cards it has shown. */
  known: Set<Id>;
}
const remembered = new Map<string, Memory>();

/** 卡片盘: cards standing in a brass groove. Swipe along, tap one to draw it. */
export function CardTray({ cards, selected, onSelect, max = 1, away, wall, filters, memory, assets, used, fresh }: CardTrayProps) {
  /** The tray answers the tap at once. Laying out a hand of cards takes a tablet several frames, the first time. */
  const dealt = useDeferredValue(true, false);
  const hand = inOrder(cards, fresh);
  const [last] = useState(() => (memory === undefined ? undefined : recall(memory, hand)));
  const [choice, setChoice] = useState<Choice>(filters && last && hand.some(isIn(last.choice)) ? last.choice : 'all');
  const tray = useRef<HTMLDivElement>(null);
  const places = useRef<Memory['places']>(null);
  places.current ??= last?.places ?? new Map();

  const shown = hand.filter(isIn(choice));
  const statements = cards.filter(isIn('statement'));
  const speakers = [...new Set(statements.map(card => card.brief))];
  /** Behind the statements stand index tabs with the names. */
  const isUnfolded = (choice === 'statement' || choice.startsWith('said by')) && statements.length >= MANY && speakers.length > 1;
  const full = max > 1 && selected.length >= max;
  const gone = away === true ? selected : away || [];

  const toggle = (id: Id) => {
    if (selected.includes(id)) onSelect(selected.filter(other => other !== id));
    else onSelect(max === 1 ? [id] : [...selected, id]);
  };
  /** A card drawn at the edge comes into view as a whole, and so does a name. */
  const reveal = ({ target }: MouseEvent<HTMLElement>) => bringIntoView((target as Element).closest('.card, .tray-key'), 'smooth');
  const remember = (now: Choice) => {
    if (memory === undefined) return;
    const known = remembered.get(memory)?.known ?? new Set();
    for (const { id } of cards) known.add(id);
    remembered.set(memory, { choice: now, places: places.current!, known });
  };
  const show = (next: Choice) => {
    feedback('page');
    remember(next);
    setChoice(next);
  };
  const keepPlace = (row: HTMLElement) => {
    const place = placeIn(row);
    if (place) places.current!.set(choice, place === 'end' ? place : { ...place, item: (place.item as HTMLElement).dataset.card });
    else places.current!.delete(choice);
    remember(choice);
  };

  const lying = shown.map(({ id }) => id).join();
  useLayoutEffect(() => {
    const row = grooveOf(tray.current), place = places.current?.get(choice);
    if (!row || !dealt) return;
    cutAtEdge(row);
    const item = place && place !== 'end' ? row.querySelector(`[data-card="${place.item}"]`) : undefined;
    if (place === 'end') bringBack(place, row);
    else if (place && item) bringBack({ ...place, item }, row);
    else row.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  }, [choice, dealt, lying]);

  useEffect(() => {
    const row = grooveOf(tray.current);
    if (!row) return;
    const sizes = new ResizeObserver(() => bringIntoView(row.querySelector('[data-selected]')));
    sizes.observe(row);
    return () => sizes.disconnect();
  }, []);

  const key = (label: string, option: Choice, style: string, other = option) => (
    <button key={label} type="button" className={cn('tray-key', style)} data-open={(option === 'statement' && isUnfolded) || undefined} aria-pressed={choice === option} onClick={() => show(choice === option ? other : option)}>
      {label}
      <span className="tray-count"><span className="sr-only">，</span>{cards.filter(isIn(option)).length}<span className="sr-only"> 张</span></span>
    </button>
  );
  return (
    <div ref={tray} className="tray" data-dealt={dealt || undefined} data-wall={wall || undefined} onClick={reveal}>
      <ScrollFade axis={wall ? 'y' : 'x'} className="tray-cards" arrange={cutAtEdge} onScroll={event => keepPlace(event.currentTarget)}>
        {dealt && shown.map(card => {
          const position = selected.indexOf(card.id);
          return (
            <CardFace
              key={card.id}
              card={card}
              asset={assets?.[card.id]}
              size={wall ? 'wall' : 'tray'}
              selected={position >= 0}
              order={max > 1 && !away ? position + 1 : undefined}
              dim={gone.includes(card.id)}
              used={used?.includes(card.id)}
              fresh={fresh?.includes(card.id)}
              disabledReason={full && position < 0 ? '位置满了，先放回一张' : undefined}
              onPress={() => toggle(card.id)}
            />
          );
        })}
        {!(dealt && shown.length) && <p className="tray-empty">{dealt && '还没有这样的卡片'}</p>}
      </ScrollFade>
      {isUnfolded && (
        <ScrollFade axis="x" className="tray-names" role="group" aria-label="只看某人说的">
          {speakers.map(name => key(name, saidBy(name), 'tray-name', 'statement'))}
        </ScrollFade>
      )}
      <div className="tray-lip brass">
        {filters && (
          <ScrollFade axis="x" className="tray-keys" role="group" aria-label="只看某一类">
            {KEYS.map(({ choice: option, label }) => key(label, option, 'tray-filter'))}
          </ScrollFade>
        )}
      </div>
    </div>
  );
}

/** What has not been looked at yet, then one kind after the other, each with the latest in front. */
function inOrder(cards: readonly CardView[], fresh: readonly Id[] = []): CardView[] {
  const hand = KINDS.flatMap(kind => cards.filter(isIn(kind)).reverse()), isNew = ({ id }: CardView) => fresh.includes(id);
  return [...hand.filter(isNew), ...hand.filter(card => !isNew(card))];
}

/** What the tray showed last. If there are new cards, it is at the beginning again, where they are. */
function recall(name: string, hand: CardView[]): Memory | undefined {
  const last = remembered.get(name), added = last && hand.find(({ id }) => !last.known.has(id));
  return added ? { ...last, choice: isIn(last.choice)(added) ? last.choice : 'all', places: new Map() } : last;
}

const grooveOf = (tray: HTMLElement | null) => tray?.querySelector<HTMLElement>('.tray-cards');

/** How much of the last card in sight has to show, and how much of it may. */
const LEAST = 1 / 3, MOST = 2 / 3;

/**
 * Makes the first cards of a row a little wider, until the edge of the tray cuts through the last one in sight.
 * Otherwise it may fall between two cards, and the row looks as if it were all there is. Where there are several rows,
 * the cards one above the other are equally wide.
 */
function cutAtEdge(row: HTMLElement): void {
  const cards = [...row.querySelectorAll<HTMLElement>('.card')], { paddingLeft, columnGap, gridTemplateRows } = getComputedStyle(row);
  const rows = gridTemplateRows.split(' ').length;
  const widerOf = (card: HTMLElement) => parseFloat(card.style.getPropertyValue('--wider')) || 0;
  const widths = cards.filter((_, i) => i % rows === 0).map(card => card.offsetWidth - widerOf(card));
  let end = parseFloat(paddingLeft), wider = 0, count = 0;
  for (const [i, width] of widths.entries()) {
    const rest = row.clientWidth - end;
    if (rest < width * LEAST) break;
    // There is always a whole one to begin with.
    if (i) [wider, count] = [Math.max(0, rest - width * MOST) / (i + MOST), i + 1];
    end += width + parseFloat(columnGap);
    if (i === widths.length - 1 && end <= row.clientWidth) count = 0;
  }
  if (!axesOf(row).x) count = 0;
  cards.forEach((card, i) => {
    const by = Math.floor(i / rows) < count ? wider : 0;
    if (Math.abs(by - widerOf(card)) < 1) return;
    if (by) card.style.setProperty('--wider', `${by}px`);
    else card.style.removeProperty('--wider');
  });
}
