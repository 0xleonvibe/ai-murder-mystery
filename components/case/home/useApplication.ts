'use client';

import { useState } from 'react';

import { useSignature } from '@/components/shared/signature';
import type { CaseCard } from '@/types/case';
import type { RoomMode } from '@/types/game';

import { USUAL_RULES, type Rules } from './ClassicRules';
import { isSpoilt, unfinishedOf } from './played';
import { useNewRoom } from './useNewRoom';
import { useSecondThought } from './useSecondThought';
import { DOUBTS, type Doubt } from './words';

/** What speaks against another game of this case. */
function doubtAbout(card: CaseCard, mode: RoomMode): Doubt | undefined {
  if (isSpoilt(card, mode)) return DOUBTS.spoilt;
  return unfinishedOf(card) && DOUBTS.begun;
}

/**
 * What has been filled in so far, and what is done with it. Kept by the book: turning the device moves the form to
 * another page and builds it anew.
 */
export function useApplication(card: CaseCard) {
  const [mode, setMode] = useState<RoomMode>('detective');
  const [rules, setRules] = useState(USUAL_RULES);
  /** Is played instead of this case. */
  const script = mode === 'classic' ? rules.script : undefined;
  const { field, sign } = useSignature();
  const { busy, problem, openRoom, clear } = useNewRoom();
  const { voiced, isSure, forget } = useSecondThought(script ? undefined : doubtAbout(card, mode));

  // Whatever was said about the old choice does not hold for the new one.
  const choose = (next: RoomMode) => {
    setMode(next);
    forget();
    clear();
  };
  const agree = (next: Rules) => {
    setRules(next);
    clear();
  };
  const start = () => {
    if (!isSure()) return;
    const { flowId, autoAdvance } = rules;
    const classic = mode === 'classic' ? { flowId, autoAdvance, customScenario: script?.json } : undefined;
    void openRoom({ mode, caseId: card.id, name: sign(), classic }, { begin: !classic });
  };
  /** Into the register, where the others are waited for. */
  const invite = () => {
    if (isSure()) void openRoom({ mode, caseId: card.id, name: sign() });
  };
  return { mode, choose, rules, agree, script, field, busy, problem, doubt: voiced, start, invite };
}
