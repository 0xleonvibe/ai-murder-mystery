'use client';

import { useEffect } from 'react';

import { useNav, type FileTab } from '@/lib/client/nav';
import { readStored, writeStored } from '@/lib/client/storage';
import type { CaseView, Id } from '@/types/case';

import { useView } from '../useView';

const TABS: readonly FileTab[] = ['evidence', 'statements', 'people', 'timeline'];

/**
 * The page the file is open at: the one that was asked for, the one `focus` is on, one with something new on it, or the
 * one it was closed at in this room. From then on the address names it, so nothing a partner finds turns the page.
 */
export function useOpenTab(asked: FileTab | undefined, focus: Id | undefined, unseen: readonly Id[]): FileTab {
  const view = useView();
  const { go } = useNav();
  const key = `mm:file-tab:${view.roomId}`;
  const open = asked ?? tabOf(view, focus) ?? tabOf(view, unseen[0]) ?? TABS.find(tab => tab === readStored(key)) ?? 'evidence';
  useEffect(() => {
    if (asked) writeStored(key, asked);
    else go('file', { tab: open, id: focus });
  }, [asked, open, focus, key, go]);
  return open;
}

function tabOf({ evidence, statements, suspects }: CaseView, id: Id | undefined): FileTab | undefined {
  const holds = (list: readonly { id: Id }[]) => list.some(item => item.id === id);
  return holds(evidence) ? 'evidence' : holds(statements) ? 'statements' : holds(suspects) ? 'people' : undefined;
}
