'use client';

import { AnimatePresence, motion } from 'motion/react';
import { createRef, useMemo, useRef, useState, type ReactNode } from 'react';

import { CardFace, CardTray, InkButton, Lamp, Paper, Pin, Stamp, TextButton, Tied, useStage } from '@/components/kit';
import { usePending } from '@/lib/client/case-store';
import { useNav } from '@/lib/client/nav';
import { useUnseen } from '@/lib/client/unseen';
import type { DeductionView, Id } from '@/types/case';

import { cardsOf } from '../talk/lines';
import { useView } from '../useView';
import { Conclusion } from './Conclusion';
import { Explanations } from './Explanations';
import { deadEnds } from './notes';
import { Panel } from './Panel';
import './Question.css';
import { Reading } from './Reading';
import { Slot } from './Slot';
import { useGlide } from './useGlide';
import { useGrip } from './useGrip';
import { useWork, type Work } from './useWork';
import { ofAttempt, ofPlacing } from './words';

interface QuestionProps {
  question: DeductionView;
  /** Another one that is not solved yet. */
  next?: Id;
  /** The cards are on the table already: only the question is another one. */
  isTrayOut: boolean;
}

/** One question with its slots around it. In front lies what is needed next: cards, the seal, explanations, the conclusion. */
export function Question({ question, next, isTrayOut }: QuestionProps) {
  const view = useView();
  const { roomId, assets } = view;
  const isWall = useStage().layout === 'short';
  const unseen = useUnseen().file;
  const waiting = usePending();
  const cards = cardsOf(view);
  const work = useWork(question, cards);
  const { phase, placed, inPlace, pulling, options } = work;
  const used = deadEnds(work.tried, placed);

  /** The card that was put down last, and where it came from. */
  const [arrival, setArrival] = useState<{ id: Id; from?: DOMRect }>();
  const put = (id: Id, from?: DOMRect, slot?: number) => {
    setArrival({ id, from });
    work.put(id, slot);
  };
  const desk = useRef<HTMLDivElement>(null);
  useGlide(desk, phase);
  const { grip, tappedAt, held, dragged, ghost, over } = useGrip(desk, { cards, sideways: isWall, onDrop: phase === 'collect' ? put : undefined });

  const select = (selected: Id[]) => {
    const added = selected.find(id => !inPlace.includes(id));
    if (added) put(added, tappedAt());
    else for (const id of inPlace) if (!selected.includes(id)) work.takeBack(id);
  };

  const knots = useMemo(() => Array.from({ length: question.slots }, () => createRef<HTMLElement>()), [question.slots]);
  const cardOf = (id: Id | null) => cards.find(card => card.id === id);
  return (
    <div ref={desk} className="question" data-phase={phase} data-tied={work.isTied || undefined} {...grip}>
      <section className="question-desk" aria-label={question.question}>
        <QuestionPaper question={question} work={work}>
          {placed.map((_, i) => <Pin key={i} ref={knots[i]} className="question-knot" />)}
        </QuestionPaper>
        <ul className="question-slots">
          {placed.map((id, i) => (
            <Slot
              key={i}
              card={cardOf(id)}
              asset={id ? assets?.evidence[id] : undefined}
              from={arrival?.id === id ? arrival?.from : undefined}
              knot={knots[i]}
              taut={pulling || phase === 'explain' || phase === 'solved'}
              over={over === i}
              onTakeBack={(phase === 'collect' || phase === 'connect') && !pulling ? work.takeBack : undefined}
            />
          ))}
        </ul>
      </section>

      <div className="question-panel">
        <AnimatePresence>
          {(phase === 'collect' || phase === 'connect') && (
            <Panel key="cards" isOut={isTrayOut} hidden={phase === 'connect'}>
              <CardTray cards={cards} selected={inPlace} onSelect={select} max={question.slots} away={dragged ? [...inPlace, dragged.card.id] : true} wall={isWall} filters memory={`${roomId}/board`} assets={assets?.evidence} used={used} fresh={unseen.filter(id => !used.includes(id))} />
            </Panel>
          )}
          {phase === 'connect' && (
            <Panel key="connect">
              <div className="question-connect">
                <InkButton label="连起来" onPress={work.connect} />
                {waiting && <Lamp busy size={56} label="正在核对" className="question-lamp" />}
              </div>
            </Panel>
          )}
          {phase === 'explain' && options && (
            <Panel key="explain"><Explanations options={options} onSettle={work.explain} /></Panel>
          )}
          {phase === 'solved' && <Panel key="solved"><Conclusion fact={question.fact} next={next} /></Panel>}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {held && (
          <motion.div key={held.id} className="question-reading" initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            <Reading card={held} />
          </motion.div>
        )}
      </AnimatePresence>
      {dragged && (
        <div ref={ghost} className="question-ghost" style={{ left: dragged.start.left, top: dragged.start.top, width: dragged.room, height: dragged.start.height, transform: `translate(${dragged.offset.x}px, ${dragged.offset.y}px)` }}>
          <CardFace card={dragged.card} asset={assets?.evidence[dragged.card.id]} size={isWall ? 'wall' : 'tray'} />
        </div>
      )}
    </div>
  );
}

function QuestionPaper({ question: { question, core, status, slots }, work: { phase, attempt, inPlace, isSealing }, children }: { question: DeductionView; work: Work; children: ReactNode }) {
  const { size } = useStage();
  const { go } = useNav();
  const words = { collect: attempt ? ofAttempt(attempt) : ofPlacing(slots, inPlace.length), connect: ofPlacing(slots, inPlace.length), explain: '连上了。', solved: '解开了。' }[phase];
  return (
    <Paper lift="high" className="question-paper">
      {size === 'compact' && <TextButton label="全部疑问" onPress={() => go('board')} className="question-back" />}
      <p className="question-rank printed">{core ? '关键疑问' : '疑问'}</p>
      <h2 className="text-sub"><Tied text={question} /></h2>
      <p role="status" className="question-state" data-missed={attempt && phase === 'collect' ? true : undefined}>
        {words.split(/(?<=。)/).map(sentence => <span key={sentence}>{sentence}</span>)}
      </p>
      {status === 'solved' && <Stamp kind="concluded" animate={isSealing} className="question-seal" />}
      {children}
    </Paper>
  );
}
