'use client';

import { cluesOf, isSecret } from '@/lib/client/classic/clues';
import { readClue } from '@/lib/client/classic/messages';
import { useSections } from '@/lib/client/classic/nav';
import { canSearch } from '@/lib/client/classic/phases';
import { useReadClues } from '@/lib/client/classic/seen';
import { useRoom } from '@/lib/client/classic/store';
import type { ClueView } from '@/types/game';

import { LaidOut } from './LaidOut';

/** 线索: every tag this player holds, the secret ones first. */
export function ClueWall() {
  const view = useRoom();
  const { openLayer } = useSections();
  useReadClues();
  const clues = cluesOf(view);
  if (!clues.length) return <p className="classic-file-empty">{canSearch(view.room.currentPhase) ? '还没有线索。挑个地方去搜一搜。' : '还没有线索。搜证的时候去各处看看，找到的都记在这里。'}</p>;

  const group = (title: string, tags: ClueView[]) => tags.length > 0 && (
    <section>
      <h2 className="printed">{title}</h2>
      <ul className="classic-clue-wall">
        {tags.map(clue => (
          <li key={clue.id}><LaidOut clue={readClue(clue)} note={clue.foundAt ? `在${clue.foundAt}找到` : '有人出示'} onPress={() => openLayer(`clue:${clue.id}`)} /></li>
        ))}
      </ul>
    </section>
  );
  return (
    <>
      {group('只有你知道', clues.filter(({ id }) => isSecret(view, id)))}
      {group('大家都知道', clues.filter(({ id }) => !isSecret(view, id)))}
    </>
  );
}
