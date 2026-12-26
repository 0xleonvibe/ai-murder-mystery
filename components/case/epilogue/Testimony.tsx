'use client';

import { useRef, useState } from 'react';

import { Art, Sprite, type SpeechHandle } from '@/components/kit';
import type { DialogueLine, Id } from '@/types/case';

import { AtHand } from '../finale/AtHand';
import { GoOn } from '../finale/GoOn';
import { Opponent } from '../finale/Opponent';
import { Retort } from '../finale/Retort';
import { personOf } from '../shell/personOf';
import { useView } from '../useView';
import './Testimony.css';

interface TestimonyProps {
  accusedId: Id;
  lines: DialogueLine[];
  /** The culprit, with nothing left to deny. Otherwise it is somebody who has not done it. */
  confession: boolean;
  /** false: the curtain is still in front of it. */
  running: boolean;
  onHeard: () => void;
}

/** The last word of the accused, before the file is closed: for the whole room, whoever has brought it about. */
export function Testimony({ accusedId, lines, confession, running, onHeard }: TestimonyProps) {
  const view = useView();
  const [emotion, setEmotion] = useState(lines[0].emotion ?? (confession ? 'broken' : 'sorrow'));
  const speech = useRef<SpeechHandle>(null);
  const accused = personOf(view, accusedId);
  return (
    <div className="testimony">
      {confession ? <Opponent id={accusedId} emotion={emotion} speaking={running} near={1} left={3} bare /> : (
        <>
          {accused?.place && <Art asset={accused.place} blur dim={0.3} />}
          <Sprite sprites={accused?.figure?.sprites} emotion={emotion} speaking={running} className="testimony-figure" />
        </>
      )}
      {running && (
        <>
          <GoOn onPress={() => speech.current?.next()} />
          <AtHand label={`${accused?.name ?? ''}的回答`} className="at-hand-alone">
            <Retort
              ref={speech}
              accusedId={accusedId}
              lines={lines}
              confession={confession}
              onLine={line => { if (line.speaker === accusedId && line.emotion) setEmotion(line.emotion); }}
              onDone={onHeard}
            />
          </AtHand>
        </>
      )}
    </div>
  );
}
