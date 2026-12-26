'use client';

import { useEffect, useRef } from 'react';

import { bringIntoView, Layer } from '@/components/kit';
import type { Id } from '@/types/case';

import { useView } from '../useView';
import { linesOf } from './lines';
import { Entry, Oath } from './Transcript';

interface RecordProps {
  person: Id;
  open: boolean;
  onClose: () => void;
}

/** 询问笔录: everything that was said, by whomever it was asked. */
export function Record({ person, open, onClose }: RecordProps) {
  return <Layer open={open} onClose={onClose} title="询问笔录"><Entries person={person} /></Layer>;
}

function Entries({ person }: { person: Id }) {
  const view = useView();
  const end = useRef<HTMLDivElement>(null);
  // One looks up what was said last.
  useEffect(() => bringIntoView(end.current), []);

  const broken = new Set(view.statements.filter(card => card.broken).map(card => card.id));
  const others = view.detectives.filter(({ isSelf }) => !isSelf);
  return (
    <>
      {linesOf(view, person).map(line => (
        <Entry key={line.id} line={line} by={others.find(({ publicId }) => publicId === line.byPublicId)?.name} broken={broken.has(line.records ?? '')} />
      ))}
      <div ref={end}><Oath /></div>
    </>
  );
}
