'use client';

import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react';

import { audio } from '@/lib/client/audio';
import { useSettings } from '@/lib/client/settings';
import { usePress } from '@/lib/client/use-press';
import { cn } from '@/lib/utils';
import type { DialogueLine, Id } from '@/types/case';

import { feedback } from '../feedback';
import { useStage } from '../Stage';
import { Stamp } from '../Stamp';
import { Tied } from '../Tied';
import { bringIntoView, isReadToTheEnd, readOn } from './scrolling';
import './Speech.css';
import { useTypewriter } from './useTypewriter';
import { useVoice } from './useVoice';

export interface SpeechHandle {
  /** The same as a tap on the text: completes the sentence, or goes on to the next. */
  next: () => void;
  /** The same as holding the text: runs ahead until it is told otherwise. */
  hurry: (on: boolean) => void;
}

interface SpeechProps {
  /** Another conversation needs another `key`. Lines may be added, and the last one may grow, while it is running. */
  lines: DialogueLine[];
  /** A line begins: time to change the face and the name. */
  onLine?: (line: DialogueLine, index: number) => void;
  /** A sentence is being stamped: it goes on record as this statement. */
  onRecord?: (statement: Id) => void;
  /** The last line has been read and dismissed. */
  onDone: () => void;
  /** More is on its way: the last line cannot be dismissed yet. */
  pending?: boolean;
  /** Without 问 and 答 in front of the lines. */
  plain?: boolean;
  /** Keeps room for the longest line from the start. In an upright window it always does. */
  roomy?: boolean;
  ref?: Ref<SpeechHandle>;
  className?: string;
}

const LETTERS_PER_SOUND = 3;

/**
 * Lines of a conversation, written out one by one. A tap completes the sentence, the next one goes on, holding runs
 * ahead. A line that is taken down gets underlined and stamped. The page it is on scrolls to keep up with the pen, and
 * is turned by a tap when there is more of a line than fits. As long as there are no lines, there is nothing.
 */
export function Speech(props: SpeechProps) {
  return props.lines.length > 0 && <Conversation {...props} />;
}

function Conversation({ lines, onLine, onRecord, onDone, pending, plain, roomy, ref, className }: SpeechProps) {
  const [index, setIndex] = useState(0);
  const [fast, setFast] = useState(false);
  const current = useRef<LineHandle>(null);
  useImperativeHandle(ref, () => ({ next: () => current.current?.next(), hurry: setFast }), []);

  const last = index >= lines.length - 1;
  const line = lines[Math.min(index, lines.length - 1)];
  const announce = useEffectEvent(() => onLine?.(line, index));
  useEffect(() => announce(), [index]);
  const nextVoice = lines[index + 1]?.voice;
  useEffect(() => audio.prepare(nextVoice), [nextVoice]);

  const press = usePress({
    onTap: () => current.current?.next(),
    onHoldStart: () => setFast(true),
    onHoldEnd: () => setFast(false),
  });
  const mark = plain ? undefined : line.speaker === 'narrator' ? '' : line.speaker === 'detective' ? '问' : '答';

  return (
    <div
      className={cn('spoken', className)}
      data-aside={mark === '' || undefined}
      data-roomy={roomy || undefined}
      data-sealed={lines.some(({ records }) => records !== undefined) || undefined}
      {...press}
    >
      <Line
        key={index}
        ref={current}
        line={line}
        mark={mark}
        fast={fast}
        waiting={last && pending}
        onNext={() => (last ? onDone() : setIndex(index + 1))}
        onRecord={onRecord}
      />
      {lines.map(({ text }, i) => <p key={i} aria-hidden className="spoken-room"><Tied text={text} /></p>)}
      <p aria-live="polite" className="sr-only">{mark && `${mark}：`}{line.text}{line.records !== undefined && '（记录在案）'}</p>
    </div>
  );
}

type LineHandle = Pick<SpeechHandle, 'next'>;

interface LineProps {
  line: DialogueLine;
  /** In the margin. Empty, the margin is still there. */
  mark?: string;
  fast: boolean;
  waiting?: boolean;
  onNext: () => void;
  onRecord?: (statement: Id) => void;
  ref: Ref<LineHandle>;
}

function Line({ line, mark, fast, waiting, onNext, onRecord, ref }: LineProps) {
  const { reducedMotion } = useStage();
  const textSpeed = useSettings(settings => settings.textSpeed);
  const text = useRef<HTMLParagraphElement>(null);
  const pen = useRef<HTMLSpanElement>(null);
  const seal = useRef<HTMLDivElement>(null);
  // Nobody is heard any more in a line that was run through.
  const [rushed, setRushed] = useState(fast);
  if (fast && !rushed) setRushed(true);
  const heard = useVoice(rushed ? undefined : line.voice);
  const { letters, at, complete, finish } = useTypewriter(line.text, {
    speed: reducedMotion ? 'instant' : textSpeed,
    fast,
    onType: count => { if (!heard && count % LETTERS_PER_SOUND === 1) audio.play('type'); },
  });
  const dry = complete ? at : Math.max(0, at - 1); // the ink of the last letter is still wet
  const done = complete && !waiting;
  const recorded = done && line.records !== undefined;

  useImperativeHandle(ref, () => ({
    next() {
      const end = recorded ? seal.current! : text.current!;
      if (!complete) finish();
      else if (!isReadToTheEnd(end)) readOn(end);
      else if (!waiting) onNext();
    },
  }), [complete, recorded, waiting, finish, onNext]);

  const announceRecord = useEffectEvent(() => onRecord?.(line.records!));
  useEffect(() => {
    if (!recorded) return;
    announceRecord();
    feedback('record', 'success');
    if (isReadToTheEnd(text.current!)) bringIntoView(seal.current!, 'smooth');
  }, [recorded]);

  const runOn = useEffectEvent(onNext);
  useEffect(() => {
    if (!done || !fast) return;
    const timer = setTimeout(() => runOn(), recorded ? 650 : 220);
    return () => clearTimeout(timer);
  }, [done, fast, recorded]);

  useEffect(() => bringIntoView(text.current!, 'instant'), []);
  usePen(pen, at, !complete);
  const rows = useRows(text, recorded);

  return (
    <>
      {mark !== undefined && <b aria-hidden>{mark}</b>}
      <div aria-hidden className="spoken-line">
        <p ref={text} className="ruled">
          {/* The same three elements from the first letter to the last: another one would have the browser restyle whole
              screens that ask what they contain, with `:has()`, for every letter. */}
          <span>{letters.slice(0, dry).join('')}</span>
          <span ref={pen}>{letters.slice(dry, at).join('')}</span>
          <span className="spoken-rest">{letters.slice(at).join('')}</span>
          {rows.map(({ delay, ...row }) => (
            <i key={row.top} className="spoken-pencil" style={row}><i style={{ animationDelay: `${delay}s` }} /></i>
          ))}
        </p>
        {line.records !== undefined && <div ref={seal} className="spoken-seal">{recorded && <Stamp kind="recorded" animate={!reducedMotion} />}</div>}
      </div>
      <button type="button" className="spoken-next" aria-label={complete ? '继续' : '显示整句'} data-ready={done || undefined}><i /></button>
    </>
  );
}

/** Every letter darkens as it dries, and the page moves on whenever the pen starts another row. */
function usePen(pen: RefObject<HTMLElement | null>, at: number, writing: boolean): void {
  const row = useRef(0);
  useEffect(() => {
    const letter = pen.current;
    if (!writing || !letter) return;
    letter.animate({ opacity: [0.2, 1] }, 140);
    if (letter.offsetTop === row.current) return;
    row.current = letter.offsetTop;
    bringIntoView(letter, 'smooth');
  }, [pen, at, writing]);
}

interface Row {
  left: number;
  top: number;
  width: number;
  /** Seconds until the pencil gets here. */
  delay: number;
}

const PENCIL_S = 0.26;

/** Where the rows of a wrapped text are, so that a pencil can run along them. */
function useRows(text: RefObject<HTMLElement | null>, active: boolean): Row[] {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    const element = text.current, words = element?.firstElementChild;
    if (!active || !element || !words) return;
    const sizes = new ResizeObserver(() => {
      const origin = element.getBoundingClientRect(), scale = origin.width / element.offsetWidth;
      setRows(Array.from(words.getClientRects(), (box, i) => ({
        left: (box.left - origin.left) / scale,
        top: (box.bottom - origin.top) / scale,
        width: box.width / scale,
        delay: i * PENCIL_S * 0.8,
      })));
    });
    sizes.observe(element);
    return () => sizes.disconnect();
  }, [text, active]);
  return rows;
}
