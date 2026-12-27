'use client';

import { useLayoutEffect, useRef, useState, type Ref } from 'react';

import { Lamp, ScrollFade, Speech, Stamp, Tied, useStage, type SpeechHandle } from '@/components/kit';
import { cn } from '@/lib/utils';
import type { DialogueLine, Id } from '@/types/case';

import { useView } from '../useView';
import type { Exchange, Line } from './lines';
import './Transcript.css';
import type { Page } from './useConversation';

interface TranscriptProps {
  page: Page;
  speech: Ref<SpeechHandle>;
  onLine: (at: number) => void;
  /** A sentence is being stamped. */
  onRecord: (statement: Id) => void;
  onDone: () => void;
}

/** What has been said: the last rounds in small print, and large below them what is being said, or was said last. */
export function Transcript({ page: { past, exchange, at, speaking }, ...speaker }: TranscriptProps) {
  const heard = [...past, ...(exchange?.asked ?? []), ...(exchange?.lines.slice(0, speaking ? at : undefined) ?? [])];
  const last = heard.at(-1);
  // Has it been spoken on this page, or does one only find it here?
  const [witnessed, setWitnessed] = useState(speaking);
  if (speaking && !witnessed) setWitnessed(true);
  return (
    <>
      <Past lines={speaking ? heard : heard.slice(0, -1)} />
      <ScrollFade className="talk-now">
        <div className="talk-writing">
          <i aria-hidden className="ruled" />
          {speaking && exchange ? <Current exchange={exchange} at={at} {...speaker} /> : (
            <>
              {last && <Said line={last} room={witnessed ? exchange?.lines : undefined} />}
              {exchange?.aside && <Aside text={exchange.aside} />}
            </>
          )}
        </div>
      </ScrollFade>
      <Oath />
    </>
  );
}

/** What stands at the foot of every page of the form. */
export const Oath = () => <p className="talk-oath printed">以上所述，句句属实。</p>;

/** Whispered by the assistant, once the answer has been heard. */
function Aside({ text }: { text: string }) {
  const { assistant } = useView().case;
  return <p className="talk-aside"><b className="printed">{assistant.name}：</b><Tied text={text} /></p>;
}

function Current({ exchange: { id, lines, arriving }, at, speech, onLine, onRecord, onDone }: Omit<TranscriptProps, 'page'> & { exchange: Exchange; at: number }) {
  // The face may be ahead of the words.
  if (!lines.some(line => line.text)) return <div className="talk-said"><b aria-hidden>答</b><Lamp busy size="2.6em" label="等一等" className="talk-waiting" /></div>;
  const { improvised } = lines[Math.min(at, lines.length - 1)];
  return (
    <>
      <Speech
        key={id}
        ref={speech}
        lines={lines}
        pending={arriving}
        roomy
        onLine={(_, index) => onLine(index)}
        onRecord={onRecord}
        onDone={onDone}
        className={cn(improvised && 'talk-idle')}
      />
      {improvised && <IdleMark />}
    </>
  );
}

/**
 * What was said last, as one finds it on the page. Looks like a line that <Speech> has written out, and takes as much
 * `room` as the lines that were spoken: nothing moves when they are over.
 */
function Said({ line: { speaker, text, records, improvised }, room = [] }: { line: Line; room?: Line[] }) {
  return (
    <div className={cn('talk-said', improvised && 'talk-idle')} data-sealed={room.some(line => line.records) || undefined}>
      <b>{markOf(speaker)}</b>
      <div>
        <p><span className={cn(records && 'kept')}><Tied text={text} /></span></p>
        {records && <Stamp kind="recorded" className="talk-seal" />}
      </div>
      {room.map(line => <p key={line.id} aria-hidden className="talk-room"><Tied text={line.text} /></p>)}
      {improvised && <IdleMark />}
    </div>
  );
}

const IdleMark = () => <span className="talk-idle-mark">闲谈</span>;

const markOf = (speaker: DialogueLine['speaker']): string => (speaker === 'narrator' ? '' : speaker === 'detective' ? '问' : '答');

/** More than ever fit. */
const RECENT = 8;

/** As many of the last lines as there is room for. Every new one pushes the older ones up, like paper in a typewriter. */
function Past({ lines }: { lines: Line[] }) {
  const { reducedMotion } = useStage();
  const stack = useRef<HTMLDivElement>(null);
  const recent = lines.slice(-RECENT).reverse();
  const newest = recent[0]?.id;
  const known = useRef(newest);

  useLayoutEffect(() => {
    const entries = [...stack.current!.children] as HTMLElement[];
    const added = entries.findIndex(entry => entry.dataset.line === known.current);
    if (newest === known.current) return;
    known.current = newest;
    const height = entries.slice(0, Math.max(1, added)).reduce((sum, entry) => sum + entry.offsetHeight, 0);
    if (!reducedMotion) stack.current!.animate([{ transform: `translateY(${height}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.16, .84, .28, 1)' });
  }, [newest, reducedMotion]);

  return <div aria-hidden className="talk-past"><div ref={stack}>{recent.map(line => <Entry key={line.id} line={line} />)}</div></div>;
}

/** A line of the record in small print. */
export function Entry({ line: { id, speaker, text, records, improvised }, by, broken }: { line: Line; by?: string; broken?: boolean }) {
  return (
    <p className={cn('talk-entry', improvised && 'talk-idle')} data-line={id}>
      <b className="printed">{markOf(speaker)}</b>
      <span>
        {by && <span className="talk-by">{by}：</span>}
        <span className={cn(records && (broken ? 'struck' : 'kept'))}><Tied text={text} /></span>
        {improvised && <span className="talk-idle-note">闲谈</span>}
      </span>
    </p>
  );
}
