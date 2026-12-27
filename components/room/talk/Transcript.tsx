'use client';

import { memo, useMemo, type ReactNode } from 'react';

import { Tied } from '@/components/kit';
import type { Person } from '@/lib/client/classic/cast';
import type { Clue, Entry } from '@/lib/client/classic/messages';
import type { Outgoing, Speaking } from '@/lib/client/classic/store';

import { Face } from '../cast/Face';
import { LaidOut } from '../file/LaidOut';
import './talk.css';

interface TranscriptProps {
  entries: readonly Entry[];
  /** Lines that are still being said. */
  speaking?: readonly Pick<Speaking, 'id' | 'characterId' | 'text'>[];
  /** Own lines that nobody has heard yet. */
  outgoing?: readonly Outgoing[];
  people: readonly Person[];
  onClue?: (clue: Clue) => void;
}

/** 笔录: who said what, in order. The last thing said is set largest. */
export function Transcript({ entries, speaking = [], outgoing = [], people, onClue }: TranscriptProps) {
  const byId = useMemo(() => new Map(people.map(person => [person.id, person])), [people]);
  const you = people.find(person => person.isYou);
  const waiting = speaking.length + outgoing.length;
  return (
    <ol className="classic-transcript" aria-live="polite">
      {entries.map((entry, i) => {
        const before = entries[i - 1];
        const goesOn = entry.kind === 'speech' && before?.kind === 'speech' && before.characterId === entry.characterId && before.mine === entry.mine;
        const person = entry.kind === 'speech' ? byId.get(entry.characterId) : undefined;
        return <Line key={entry.id} entry={entry} person={person} goesOn={goesOn} isLast={!waiting && i === entries.length - 1} onClue={onClue} />;
      })}
      {outgoing.map(line => you && <Speech key={line.id} person={you} isMine isLast={!speaking.length}><span className="classic-transcript-sent"><Tied text={line.text} /></span><Flame /></Speech>)}
      {speaking.map(line => {
        const person = byId.get(line.characterId);
        return person && <Speech key={line.id} person={person} isLast isGrowing={line.text !== ''}>{line.text || <span className="text-ink-soft">正在斟酌</span>}<Flame /></Speech>;
      })}
    </ol>
  );
}

interface LineProps {
  entry: Entry;
  person?: Person;
  goesOn: boolean;
  isLast: boolean;
  onClue?: (clue: Clue) => void;
}

/** Remembered: while somebody speaks, the list is drawn again with every word. */
const Line = memo(function Line({ entry, person, goesOn, isLast, onClue }: LineProps) {
  switch (entry.kind) {
    case 'speech':
      return person && <Speech person={person} isMine={entry.mine} goesOn={goesOn} isLast={isLast}><Tied text={entry.text} /></Speech>;
    case 'narration':
      return <li className="classic-transcript-narration"><Tied text={entry.text} /></li>;
    case 'note':
      return <li className="classic-transcript-note"><Tied text={entry.text} /></li>;
    case 'clue':
      return <li><LaidOut brief={!entry.shownBy} clue={entry.clue} note={entry.shownBy ? `${entry.shownBy}拿出来的` : `在${entry.clue.place}找到`} onPress={() => onClue?.(entry.clue)} /></li>;
  }
});

interface SpeechProps {
  person: Person;
  isMine?: boolean;
  /** The one before was by the same person. */
  goesOn?: boolean;
  isLast?: boolean;
  /** Word by word. It is read out when it is finished, not again with every word. */
  isGrowing?: boolean;
  children: ReactNode;
}

function Speech({ person, isMine, goesOn, isLast, isGrowing, children }: SpeechProps) {
  return (
    <li aria-hidden={isGrowing} className="classic-speech" data-mine={isMine || undefined} data-goes-on={goesOn || undefined} data-last={isLast || undefined}>
      {!goesOn && <Face person={person} className="classic-speech-face" />}
      {!goesOn && <span className="printed classic-speech-name">{person.name}{isMine && ' · 你'}</span>}
      <p className="classic-speech-text">{children}</p>
    </li>
  );
}

/** Something is on its way: the wick will not burn steadily. */
function Flame() {
  return <i aria-hidden className="classic-flame" />;
}
