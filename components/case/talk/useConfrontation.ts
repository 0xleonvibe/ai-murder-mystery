'use client';

import { useState, type RefObject } from 'react';

import { useStage } from '@/components/kit';
import { act, useCaseStore } from '@/lib/client/case-store';
import { present } from '@/lib/client/moments';
import type { CardView, Id } from '@/types/case';

import { cardIn } from './Hand';
import { slap } from './slap';
import type { Conversation } from './useConversation';

interface Pair {
  claim: CardView;
  card: CardView;
}

/** 当面对质. */
export function useConfrontation(person: Id, { turn, hear }: Conversation, { tray, pin }: Record<'tray' | 'pin', RefObject<HTMLElement | null>>) {
  const { reducedMotion } = useStage();
  const [running, setRunning] = useState(false);

  /** `onHeard` is told whether the sentence still stands, and there is somebody left who would listen to another try. */
  async function confront(pair: Pair, onHeard: (again: boolean) => void): Promise<void> {
    if (running) return;
    setRunning(true);
    const page = turn();
    // Hit or miss, it begins in the same way. No card to be seen: the tray is showing another kind.
    const strip = pin.current?.parentElement, card = cardIn(tray.current, pair.card.id);
    const thrown = strip && card ? slap(card, strip, reducedMotion) : undefined;
    const [outcome] = await Promise.all([act({ type: 'confront', characterId: person, statementId: pair.claim.id, cardId: pair.card.id }), thrown?.landed]);

    if (outcome?.effect === 'breakthrough') {
      // First the page tears, then somebody looks for words.
      await present({ ...outcome, gained: [], unlockedScenes: [], tip: undefined }, { skipLines: true });
      thrown?.end();
      hear({ ...outcome, effect: undefined }, page);
      onHeard(false);
    } else {
      await thrown?.back();
      if (outcome?.effect) {
        hear(outcome, page);
        onHeard(useCaseStore.getState().view!.credibility > 0);
      } else void present(outcome);
    }
    setRunning(false);
  }

  return { running, confront };
}
