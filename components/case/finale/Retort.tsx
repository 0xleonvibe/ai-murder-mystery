'use client';

import { useImperativeHandle, useRef, useState, type Ref } from 'react';

import { Paper, ScrollFade, Speech, type SpeechHandle } from '@/components/kit';
import type { DialogueLine, Id } from '@/types/case';

import { personOf } from '../shell/personOf';
import { useView } from '../useView';
import './Retort.css';

interface RetortProps {
  /** Whom the detective is talking to. */
  accusedId: Id;
  lines: DialogueLine[];
  onLine: (line: DialogueLine) => void;
  onDone: () => void;
  /** There is nothing left to deny: the transcript of a confession, with the oath under it. */
  confession: boolean;
  ref?: Ref<SpeechHandle>;
}

/** What the accused has to say, taken down on a piece of paper on our side of the table. */
export function Retort({ accusedId, lines, onLine, onDone, confession, ref }: RetortProps) {
  const view = useView();
  const { assistant } = view.case;
  const [speaker, setSpeaker] = useState(lines[0].speaker);
  const speech = useRef<SpeechHandle>(null);
  useImperativeHandle(ref, () => speech.current!, []);

  // 问 and 答 are enough for two. As soon as somebody else has a say, the names stand above the words.
  const isReminder = lines.every(line => line.speaker === assistant.id);
  const isCrowd = lines.some(line => ![accusedId, 'detective', 'narrator'].includes(line.speaker));
  const heading = isReminder ? `${assistant.name}提醒` : isCrowd ? (personOf(view, speaker)?.name ?? '\u00a0') : undefined;
  return (
    // The words take their taps themselves; the margins belong to them as well.
    <Paper ref={makeRoom} cut={confession ? 'sheet' : 'chit'} lift="high" className="retort" data-confession={confession || undefined} onClick={() => speech.current?.next()}>
      <ScrollFade className="retort-body">
        {heading && <p className="printed">{heading}</p>}
        <Speech
          ref={speech}
          lines={lines}
          plain={heading !== undefined}
          onLine={line => {
            setSpeaker(line.speaker);
            onLine(line);
          }}
          onDone={onDone}
        />
      </ScrollFade>
      {confession && <p className="retort-oath printed">以上所述，句句属实。</p>}
    </Paper>
  );
}

/** The lamp is pushed back by as much as the paper needs. */
function makeRoom(paper: HTMLElement | null) {
  const table = paper?.closest<HTMLElement>('.showdown');
  if (!paper || !table) return;
  const sizes = new ResizeObserver(() => table.style.setProperty('--retort', `${paper.offsetHeight}px`));
  sizes.observe(paper);
  return () => sizes.disconnect();
}
