'use client';

import { useState } from 'react';

import { Art, useStage } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import { useUnseen } from '@/lib/client/unseen';
import type { DeductionView, Id } from '@/types/case';

import { Blank } from '../dossier/Blank';
import { useView } from '../useView';
import './Board.css';
import { Question } from './Question';
import { QuestionList } from './QuestionList';

/** 推理: the questions of the case, pinned up in a row, and the one that is being worked on. */
export function Board({ deductionId }: { deductionId?: Id }) {
  const { deductions, assets } = useView();
  const { go } = useNav();
  const { layout, size } = useStage();
  const unseen = useUnseen().board;

  const questions = [...deductions].sort((a, b) => Number(a.status === 'solved') - Number(b.status === 'solved'));
  // Where there is room for both, one is always open. It stays open when it is solved and moves to the end of the row.
  const both = size === 'regular';
  const [first, setFirst] = useState<Id>();
  const [hasSwitched, setSwitched] = useState(false);
  if (both && !first && questions.length) setFirst(questions[0].id);
  const open = byId(deductions, deductionId) ?? (both ? byId(deductions, first) : undefined);
  const next = questions.find(({ id, status }) => id !== open?.id && status !== 'solved');

  return (
    <>
      {assets && <Art asset={assets.keyart} blur dim={0.5} className="touch-none" />}
      <h1 className="sr-only">推理</h1>
      <div className="board">
        {questions.length === 0 && (
          <Blank title="还没有疑问" text="证物和证词对不上的地方，会变成疑问钉到这里。先去现场多看几处，再找人多问几句。" action={{ label: '打开地图', onPress: () => go('map') }} />
        )}
        {questions.length > 0 && (both || !open) && <QuestionList questions={questions} current={open?.id} unseen={unseen} across={layout === 'short' || (layout === 'tall' && both)} onOpen={() => setSwitched(true)} />}
        {open && <Question key={open.id} question={open} next={next?.id} isTrayOut={both && hasSwitched} />}
      </div>
    </>
  );
}

const byId = (questions: DeductionView[], id: Id | undefined) => questions.find(question => question.id === id);
