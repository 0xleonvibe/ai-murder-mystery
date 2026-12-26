'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';

import { feedback, leaveAtTop, Sheet, Stub, Stubs, Tabs } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import { usePreload } from '@/lib/client/preload';
import { isSolved } from '@/lib/client/view';

import { useView } from '../useView';
import { Backdrop } from './Backdrop';
import './Chapters.css';
import { EndingText } from './EndingText';
import { FatesPage } from './FatesPage';
import { PaceKeys } from './PaceKeys';
import { ReplayPage } from './ReplayPage';
import { roleOf } from './roles';
import { CHAPTERS, filesOf, sceneryOf, type ChapterId } from './scenery';
import { ScorePage } from './ScorePage';
import { SolutionPage } from './SolutionPage';
import { usePages } from './usePages';
import { useReplay } from './useReplay';
import { WaysOn } from './WaysOn';

const CLOCK_KEY = { playing: '暂停', paused: '接着放', over: '重放' };

interface ChaptersProps {
  /** Nobody here has read them yet. */
  isNew: boolean;
  onClose: () => void;
}

/**
 * The last pages of the file. As long as the case got away there is only the first of them, and two ways on; with the
 * truth all of them can be turned to.
 */
export function Chapters({ isNew, onClose }: ChaptersProps) {
  const view = useView();
  const { layers } = useNav();
  const truth = view.epilogue?.truth;
  const [person, setPerson] = useState(0);
  const [isBilled, setBilled] = useState(!isNew);

  const isEmpty: Partial<Record<ChapterId, boolean>> = { replay: !truth?.replay.length, fates: !truth?.epilogues.length };
  const chapters = truth ? CHAPTERS.filter(({ id }) => !isEmpty[id]) : CHAPTERS.slice(0, 1);
  // Whoever gave up wants the truth, not the words they have read already.
  const [chapter, setChapter] = usePages(chapters.map(({ id }) => id), truth && !isSolved(view.epilogue) ? 'truth' : 'ending');
  const next = chapters[chapters.findIndex(({ id }) => id === chapter) + 1];
  const replay = useReplay(truth?.replay ?? [], chapter === 'replay' && !layers.includes('settings'));
  const fates = (truth?.epilogues ?? []).flatMap(({ characterId, ...fate }) => { const role = roleOf(view, characterId); return role ? [{ role, ...fate }] : []; });

  const turnTo = (id: ChapterId) => {
    feedback('page');
    setChapter(id);
  };
  const [entryAhead, personAhead] = [replay.at + 1, person + 1];
  const isWithin = (chapter === 'replay' && entryAhead < (truth?.replay.length ?? 0)) || (chapter === 'fates' && personAhead < fates.length);
  usePreload(filesOf(view.case.theme, isWithin ? sceneryOf(view, chapter, entryAhead, personAhead) : sceneryOf(view, next?.id ?? 'score', 0, 0)));

  const page: Record<ChapterId, () => ReactNode> = {
    ending: () => <EndingText />,
    truth: () => <SolutionPage />,
    replay: () => <ReplayPage replay={replay} />,
    fates: () => <FatesPage fates={fates} current={person} onSelect={setPerson} />,
    score: () => <ScorePage read={isBilled} onRead={() => setBilled(true)} />,
  };
  const footer = truth ? (
    <Stubs className="chapters-stubs">
      {chapter === 'replay' && <Stub label={CLOCK_KEY[replay.state]} onPress={replay.toggle} />}
      {chapter === 'replay' && <PaceKeys pace={replay.pace} onChange={replay.setPace} />}
      {chapter === 'fates' && personAhead < fates.length && <Stub label="下一位" note={fates[personAhead].role.name} onPress={() => setPerson(personAhead)} />}
      {next ? <Stub label="接着看" note={next.label} onPress={() => turnTo(next.id)} /> : <Stub label="合上案卷" onPress={onClose} />}
    </Stubs>
  ) : <WaysOn />;

  return (
    <>
      <Backdrop {...sceneryOf(view, chapter, replay.at, person)} />
      <Sheet
        label="案卷末页"
        className="chapters"
        tabs={truth && <Tabs label="案卷末页" tabs={chapters} current={chapter} onSelect={setChapter} />}
        footer={footer}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={chapter}
            ref={leaveAtTop}
            initial={{ opacity: 0, transform: 'translateX(22px)' }}
            animate={{ opacity: 1, transform: 'translateX(0px)' }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.28, ease: [0.16, 0.84, 0.28, 1] }}
          >
            {page[chapter]()}
          </motion.div>
        </AnimatePresence>
      </Sheet>
    </>
  );
}
