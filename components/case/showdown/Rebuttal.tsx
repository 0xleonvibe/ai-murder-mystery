'use client';

import { useImperativeHandle, useRef, useState, type Ref } from 'react';

import type { DialogueLine } from '@/types/case';

import { useKeptInSight } from '../finale/useKeptInSight';
import './Rebuttal.css';
import { Strip, type StripHandle } from './Strip';

interface RebuttalProps {
  lines: DialogueLine[];
  onLine: (line: DialogueLine) => void;
  onHeard: () => void;
  ref?: Ref<StripHandle>;
}

/** What the culprit says against the report: strip after strip, until nothing of it can be read any more. */
export function Rebuttal({ lines, onLine, onHeard, ref }: RebuttalProps) {
  const [at, setAt] = useState(0);
  const [read, setRead] = useState(false);
  const current = useRef<StripHandle>(null);
  const pile = useRef<HTMLOListElement>(null);
  useImperativeHandle(ref, () => ({ next: () => current.current?.next() }), []);
  // What has to be proven takes some of the room now, and again after a mistake: the last sentence stays in sight.
  useKeptInSight(read, () => pile.current!, true);
  const onRead = () => {
    if (at + 1 < lines.length) {
      setAt(at + 1);
      onLine(lines[at + 1]);
    } else {
      setRead(true);
      onHeard();
    }
  };
  return (
    <ol ref={pile} aria-live="polite" className="rebuttal">
      {lines.slice(0, at + 1).map(({ text, voice }, i) => {
        const isLast = i === at && !read;
        return <Strip key={i} ref={isLast ? current : undefined} text={text} voice={isLast ? voice : undefined} onRead={onRead} />;
      })}
    </ol>
  );
}
