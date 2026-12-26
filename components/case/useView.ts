'use client';

import { useCase } from '@/lib/client/case-store';
import type { CaseView } from '@/types/case';

/** The room as this player may see it. For everything below <Screen>, which is only there while there is a view. */
export function useView(): CaseView {
  const view = useCase();
  if (!view) throw new Error('useView needs an open room');
  return view;
}
