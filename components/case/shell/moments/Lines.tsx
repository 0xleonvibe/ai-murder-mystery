'use client';

import { useRef, useState } from 'react';

import { Art, Paper, Rule, ScrollFade, Speech, Sprite, TextButton, type SpeechHandle } from '@/components/kit';
import type { DialogueLine } from '@/types/case';

import { useView } from '../../useView';
import { personOf } from '../personOf';
import { Cover } from './Cover';
import './Lines.css';

interface LinesProps {
  lines: DialogueLine[];
  onDone: () => void;
  onSkip: () => void;
}

/** What is said while no screen of its own is open for it: whoever speaks steps in front, the words are on a page below. */
export function Lines({ lines, onDone, onSkip }: LinesProps) {
  const view = useView();
  const speech = useRef<SpeechHandle>(null);
  const [at, setAt] = useState(0);
  const { speaker } = lines[at];
  // Whoever has spoken stays in the picture while the detective or the narrator has the word.
  const seen = lines.slice(0, at + 1).findLast(line => personOf(view, line.speaker)?.figure);
  const person = seen && personOf(view, seen.speaker);
  const name = personOf(view, speaker)?.name;

  return (
    <Cover onNext={() => speech.current?.next()}>
      <div className="lines">
        {person?.place && <Art asset={person.place} blur dim={0.34} />}
        {person && <Sprite key={seen.speaker} {...person.figure} emotion={seen.emotion} align="aside" speaking={speaker === seen.speaker} className="lines-figure" />}
        <Paper lift="high" className="lines-page">
          {name && <h2 className="text-head pt-1 pb-2">{name}</h2>}
          {name && <Rule />}
          <ScrollFade className="lines-body">
            <Speech ref={speech} plain lines={lines} onLine={(_, index) => setAt(index)} onDone={onDone} />
          </ScrollFade>
          {lines.length > 1 && <TextButton label="跳过" onPress={onSkip} className="lines-skip" />}
        </Paper>
      </div>
    </Cover>
  );
}
