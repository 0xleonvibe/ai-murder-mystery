'use client';

import { useEffect } from 'react';

import type { FileTab } from '@/lib/client/nav';
import { readStored, writeStored } from '@/lib/client/storage';
import type { CaseView, Id } from '@/types/case';

import { useView } from '../useView';

const KEY = 'mm:file-tab';
const TABS: readonly FileTab[] = ['evidence', 'statements', 'people', 'timeline'];

/** The tab the file is open at: the one that was asked for, the one `focus` is on, or the one it was closed at. */
export function useOpenTab(tab: FileTab | undefined, focus: Id | undefined): FileTab {
  const view = useView();
  const open = tab ?? tabOf(view, focus) ?? TABS.find(id => id === readStored(KEY)) ?? 'evidence';
  useEffect(() => writeStored(KEY, open), [open]);
  return open;
}

function tabOf({ evidence, statements, suspects }: CaseView, id: Id | undefined): FileTab | undefined {
  const holds = (list: readonly { id: Id }[]) => list.some(item => item.id === id);
  return holds(evidence) ? 'evidence' : holds(statements) ? 'statements' : holds(suspects) ? 'people' : undefined;
}
