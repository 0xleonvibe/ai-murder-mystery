'use client';

import { useEffect } from 'react';
import { create } from 'zustand';

import { takeInHand, useInHand } from '@/components/shared/in-hand';
import { listCases } from '@/lib/client/api';
import { loadFont } from '@/lib/client/fonts';
import { onReconnect } from '@/lib/client/reconnect';
import type { CaseCard } from '@/types/case';

import { unfinishedOf } from './played';

interface Catalogue {
  /** null until the first answer. */
  cases: CaseCard[] | null;
  /** Why there is no list, ready to be shown. */
  problem: string | null;
}

/** Outlives the page: whoever comes back from a room finds the shelf as it was, while the list is fetched again. */
export const useCatalogue = create<Catalogue>(() => ({ cases: null, problem: null }));

/** What the player most likely came for: the investigation left last, or else the first case still unsolved. */
function firstChoice(cases: CaseCard[]): CaseCard | undefined {
  const leftAt = (card: CaseCard) => unfinishedOf(card)?.updatedAt ?? 0;
  const [latest] = cases.filter(leftAt).sort((a, b) => leftAt(b) - leftAt(a));
  return latest ?? cases.find(card => !card.bestRank) ?? cases[0];
}

export async function fetchCatalogue(): Promise<void> {
  useCatalogue.setState({ problem: null });
  const reply = await listCases();
  if (!reply.ok) {
    useCatalogue.setState({ problem: reply.error.message });
    return;
  }
  const cases = reply.data, choice = firstChoice(cases);
  if (choice && !cases.some(card => card.id === useInHand.getState().id)) takeInHand(choice.id);
  useCatalogue.setState({ cases });
  void loadFont(JSON.stringify(cases));
}

/** Keeps the list current: when the shelf comes into view, and when the connection is back. */
export function useFreshCatalogue(): void {
  useEffect(() => {
    void fetchCatalogue();
    return onReconnect(() => { void fetchCatalogue(); });
  }, []);
}
