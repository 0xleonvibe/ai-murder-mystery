'use client';

import { useEffect, useState } from 'react';

import type { StampKind } from '@/components/kit';
import { isSolved } from '@/lib/client/view';
import type { CaseView } from '@/types/case';

import { useView } from '../../useView';
import { drawCard, type CardFacts } from './drawCard';
import { elapsed } from './elapsed';

interface Card {
  /** For the page. A data address: Safari does not save pictures from any other one made here. */
  src: string;
  file: File;
}

function factsOf(view: CaseView): CardFacts {
  const { assets, case: { theme, title }, detectives, epilogue, progress } = view;
  const solved = isSolved(epilogue), rank = epilogue?.truth?.score.rank;
  const stamps: StampKind[] = [solved ? 'closed' : 'cold'];
  if (rank) stamps.push(`rank-${rank}`);
  const rows: CardFacts['rows'] = [['侦探', detectives.map(({ name }) => name).join('、')]];
  if (epilogue?.worked !== undefined) rows.push(['用时', elapsed(epilogue.worked)]);
  rows.push(['拆穿', `${progress.contradictions} 句谎话`]);
  return {
    theme,
    title,
    art: assets?.keyart,
    stamps,
    // Nobody swears to a file that was never closed.
    oath: solved ? '以上所述，句句属实。' : '此案悬而未决。',
    rows,
  };
}

function dataAddress(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Draws the card of the case once. undefined: not dry yet. null: this browser cannot do it. */
export function useCard(): Card | null | undefined {
  const view = useView();
  const [facts] = useState(() => factsOf(view));
  const [card, setCard] = useState<Card | null>();
  useEffect(() => {
    let current = true;
    const make = async () => {
      const canvas = await drawCard(facts);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      if (!blob) throw new Error('no picture');
      return { src: await dataAddress(blob), file: new File([blob], `提灯问案-${facts.title}.jpg`, { type: 'image/jpeg' }) };
    };
    make().then(made => { if (current) setCard(made); }, () => { if (current) setCard(null); });
    return () => { current = false; };
  }, [facts]);
  return card;
}

/** Only on a secure address, and not in every browser. Without it the picture is saved by holding it. */
export function canShare(card: Card | null | undefined): card is Card {
  return Boolean(card && navigator.canShare?.({ files: [card.file] }));
}
