'use client';

import { useEffect } from 'react';

import { Tear, spriteFor } from '@/components/kit';
import type { CaseAction } from '@/types/case';

import { useView } from '../../useView';

interface BreakthroughProps {
  action: Extract<CaseAction, { type: 'confront' }>;
  /** Credibility before it. */
  before: number;
  onDone: () => void;
}

/** 拆穿: the page of somebody's statement tears, and the face behind it shows. */
export function Breakthrough({ action, before, onDone }: BreakthroughProps) {
  const { assets, case: { theme }, credibility, suspects, evidence, statements, facts } = useView();
  const suspect = suspects.find(person => person.id === action.characterId);
  const statement = statements.find(({ id }) => id === action.statementId);
  const card = [...evidence, ...statements, ...facts].find(({ id }) => id === action.cardId);
  const known = Boolean(suspect && statement && card);
  useEffect(() => { if (!known) onDone(); }, [known, onDone]);
  if (!suspect || !statement || !card) return null;
  return (
    <Tear
      statement={statement.title}
      card={card}
      asset={assets?.evidence[card.id]}
      sprite={spriteFor(theme, assets?.sprites[suspect.id], 'shock')}
      backdrop={assets?.scenes[suspect.homeSceneId]}
      breaks={suspect.cracks}
      credibility={{ from: before, to: credibility }}
      onDone={onDone}
    />
  );
}
