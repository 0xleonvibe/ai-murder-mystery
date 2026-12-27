'use client';

import { feedback, Icon, Paper, Photo, Tied, Words } from '@/components/kit';
import { pictureOf } from '@/lib/client/classic/clues';
import type { Clue } from '@/lib/client/classic/messages';
import { useRoom } from '@/lib/client/classic/store';

import './file.css';

interface LaidOutProps {
  clue: Clue;
  note: string;
  /** Only what it is called: the words are read when it is taken up. */
  brief?: boolean;
  onPress: () => void;
}

/** An evidence tag lying on a page. A tap takes it up. */
export function LaidOut({ clue, note, brief, onPress }: LaidOutProps) {
  const picture = pictureOf(useRoom(), clue);
  return (
    <button type="button" className="classic-laid-out" data-brief={brief || undefined} onClick={() => { feedback('examine'); onPress(); }}>
      <Paper stock="kraft" cut="chit" className="classic-laid-out-tag">
        {picture && <Photo small asset={picture} tilt={-1.5} className="classic-laid-out-photo" />}
        <span className="printed">{note}</span>
        <b><Words text={clue.title} /></b>
        {!brief && <span className="classic-laid-out-text"><Tied text={clue.text} /></span>}
        <Icon name="lens" className="classic-laid-out-lens" />
      </Paper>
    </button>
  );
}
