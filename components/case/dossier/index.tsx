'use client';

import { useLayoutEffect, useRef } from 'react';

import { Art, Sheet, Stub, Stubs, Tabs } from '@/components/kit';
import { useNav, type FileTab } from '@/lib/client/nav';
import { useUnseen } from '@/lib/client/unseen';
import type { Id } from '@/types/case';

import { useView } from '../useView';
import './Dossier.css';
import { EvidenceCloseUp } from './EvidenceCloseUp';
import { EvidencePage } from './EvidencePage';
import { PeoplePage } from './PeoplePage';
import { StatementsPage } from './StatementsPage';
import { TimelinePage } from './TimelinePage';
import { useOpenTab } from './useOpenTab';

export { EvidenceCloseUp } from './EvidenceCloseUp';

/** `focus`: the card or person the file is opened at. Without a `tab` it opens where it was closed. */
export function Dossier({ tab, focus }: { tab?: FileTab; focus?: Id }) {
  const { evidence, statements, suspects, assets, case: { victim } } = useView();
  const { go } = useNav();
  const unseen = useUnseen().file;
  const open = useOpenTab(tab, focus);
  const person = suspects.find(({ id }) => id === focus) ?? (focus === victim.id ? undefined : suspects[0]);

  // Every page is in the same paper. A new one is read from the top, not from where the last one was left.
  const page = useRef<HTMLDivElement>(null);
  const pageId = open === 'people' ? (person ?? victim).id : open;
  useLayoutEffect(() => { page.current?.closest('.scroll-fade')?.scrollTo(0, 0); }, [pageId]);

  const isNew = ({ id }: { id: Id }) => unseen.includes(id);
  const tabs = [
    { id: 'evidence', label: '证物', count: evidence.length, fresh: evidence.some(isNew) },
    { id: 'statements', label: '证词', count: statements.length, fresh: statements.some(isNew) },
    { id: 'people', label: '人物' },
    { id: 'timeline', label: '时间线' },
  ] as const;
  const unasked = person?.topics.filter(topic => !topic.done).length;
  return (
    <>
      {assets && <Art asset={assets.keyart} dim={0.6} className="touch-none" />}
      <h1 className="sr-only">卷宗</h1>
      <Sheet
        label="卷宗"
        spread
        className="dossier"
        tabs={<Tabs label="卷宗" tabs={tabs} current={open} onSelect={id => go('file', { tab: id })} />}
        footer={open === 'people' && person && (
          <Stubs><Stub label="去问话" note={unasked ? `还有 ${unasked} 件事没问` : undefined} onPress={() => go('person', { id: person.id })} /></Stubs>
        )}
      >
        <div key={open} ref={page} className="dossier-page">
          {open === 'evidence' && <EvidencePage focus={focus} unseen={unseen} />}
          {open === 'statements' && <StatementsPage focus={focus} unseen={unseen} />}
          {open === 'people' && <PeoplePage person={person} />}
          {open === 'timeline' && <TimelinePage focus={focus} />}
        </div>
      </Sheet>
      <EvidenceCloseUp evidenceId={open === 'evidence' ? (focus ?? null) : null} onClose={() => go('file', { tab: 'evidence' })} />
    </>
  );
}
