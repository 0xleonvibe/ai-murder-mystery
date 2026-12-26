'use client';

import type { ReactNode } from 'react';

import { leaveAtTop, Sheet, Tabs } from '@/components/kit';
import { cluesOf } from '@/lib/client/classic/clues';
import { useSections, type CaseFileTab } from '@/lib/client/classic/nav';
import { useUnread } from '@/lib/client/classic/seen';
import { useRoom } from '@/lib/client/classic/store';

import { ClueWall } from './ClueWall';
import './file.css';
import { People } from './People';
import { Story } from './Story';
import { Timeline } from './Timeline';

const PAGES: Record<CaseFileTab, ReactNode> = { clues: <ClueWall />, people: <People />, timeline: <Timeline />, story: <Story /> };

/** 案卷: everything that can be looked up, in every phase. */
export function CaseFile() {
  const view = useRoom();
  const { tab, openTab } = useSections();
  const unread = useUnread();
  const tabs = [
    { id: 'clues', label: '线索', count: cluesOf(view).length, fresh: unread.clues },
    { id: 'people', label: '人物' },
    { id: 'timeline', label: '时间线' },
    { id: 'story', label: '案情' },
  ] as const;
  return (
    <Sheet spread label="案卷" tabs={<Tabs label="案卷的几部分" tabs={tabs} current={tab} onSelect={openTab} />}>
      <div key={tab} ref={leaveAtTop} className="classic-file-page">{PAGES[tab]}</div>
    </Sheet>
  );
}
