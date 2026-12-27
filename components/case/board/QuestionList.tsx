'use client';

import { motion, type MotionStyle } from 'motion/react';

import { Dab, feedback, Paper, Pin, ScrollFade, Stamp, Tied, Words } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import { countOf } from '@/lib/numerals';
import type { DeductionView, Id } from '@/types/case';

import './QuestionList.css';

interface QuestionListProps {
  /** Unsolved ones first. */
  questions: DeductionView[];
  current?: Id;
  unseen: readonly Id[];
  /** Hung up side by side instead of one below the other. */
  across: boolean;
  onOpen: () => void;
}

/** Every question on a note of its own, all of them pinned to one cord. */
export function QuestionList({ questions, current, unseen, across, onOpen }: QuestionListProps) {
  const { go } = useNav();
  return (
    <nav aria-label="疑问" className="question-list" data-across={across || undefined}>
      <ScrollFade axis={across ? 'x' : 'y'} className="question-list-view">
        <ul>
          {questions.map((question, i) => (
            <motion.li key={question.id} layout="position" transition={{ duration: 0.4 }} style={{ '--turn': Math.min(i, 6) } as MotionStyle}>
              <Note
                question={question}
                current={question.id === current}
                lit={current ? question.id === current : question.status !== 'solved'}
                fresh={unseen.includes(question.id)}
                onPress={() => {
                  feedback('page');
                  onOpen();
                  go('board', { id: question.id });
                }}
              />
            </motion.li>
          ))}
        </ul>
      </ScrollFade>
    </nav>
  );
}

interface NoteProps {
  question: DeductionView;
  current: boolean;
  /** The lamp stands by the one that is being worked on, or by all that still need work. */
  lit: boolean;
  fresh: boolean;
  onPress: () => void;
}

function Note({ question: { question, status, core, slots, fact }, current, lit, fresh, onPress }: NoteProps) {
  const state = status === 'open' ? `要${countOf(slots)}张卡` : status === 'linked' ? '还差一个解释' : fact && <Words text={fact.title} />;
  return (
    <button type="button" className="question-note" data-status={status} data-lit={lit || undefined} aria-current={current || undefined} onClick={onPress}>
      <Paper cut="chit" lift={lit ? 'high' : 'low'} className="question-note-paper">
        <span className="question-note-text"><Tied text={question} /></span>
        <span className="question-note-state"><span>{core && status !== 'solved' && <b>关键</b>}{state}</span></span>
        {status === 'solved' && <Stamp kind="concluded" className="question-note-stamp" />}
        {fresh && <Dab />}
      </Paper>
      <Pin className="question-note-pin" />
    </button>
  );
}
