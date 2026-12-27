'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

import { feedback, Paper, Sheet, Slip, Spine, Tabs, useStage } from '@/components/kit';
import { usePress } from '@/lib/client/use-press';
import type { CharacterScript } from '@/types/game';

import { CHAPTERS, Chapter, type ChapterId } from './chapters';
import type { Open } from './Script';
import './script.css';

interface BookletProps {
  character: CharacterScript;
  open: Open;
  onOpen: (open: Open) => void;
}

/** A thumb travels less than an eye. */
const REACH = 1.6;

/** 册子: covered until it is held open, so that nobody at the table reads along. */
export function Booklet({ character, open, onOpen }: BookletProps) {
  const { remark } = useStage();
  const [chapter, setChapter] = useState<ChapterId>('life');
  const page = useRef<HTMLDivElement>(null);
  useScrollByHolding(page, open === 'held');

  const show = (next: Open) => {
    feedback('page');
    onOpen(next);
  };
  const press = usePress({
    onTap: event => {
      // 0 = a keyboard, or a screen reader that says it only into one ear.
      if (event.detail === 0) return show('laid');
      feedback('tap');
      remark('按住别放，才翻得开', event.currentTarget);
    },
    onHoldStart: () => show('held'),
    onHoldEnd: () => show('shut'),
  });

  return (
    <Sheet
      label="我的剧本"
      stock="form"
      className="classic-script-sheet"
      covered={open === 'shut'}
      tabs={<Tabs label="剧本的章节" tabs={CHAPTERS} current={chapter} onSelect={setChapter} />}
      // Not a footer: from here it can cover the whole page, without scrolling along or fading at the edges.
      footer={
        <button type="button" className="classic-script-cover" data-open={open === 'shut' ? undefined : open} aria-label="按住翻开剧本" aria-hidden={open === 'laid'} tabIndex={open === 'laid' ? -1 : undefined} {...press}>
          <span className="classic-script-cloth">
            <Slip vertical size="large" title={character.name} sub="剧本" />
            <Paper cut="chit" className="classic-script-hint"><b>按住翻开，松手合上</b><span>只给你一个人看</span></Paper>
            <Spine />
          </span>
        </button>
      }
    >
      <div ref={page}><Chapter id={chapter} character={character} /></div>
    </Sheet>
  );
}

/** The finger that holds the cover open also moves the page. */
function useScrollByHolding(page: RefObject<HTMLElement | null>, held: boolean): void {
  useEffect(() => {
    const scroller = page.current?.parentElement;
    if (!held || !scroller) return;
    let last: number | undefined;
    const move = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      if (last !== undefined) scroller.scrollTop -= (event.clientY - last) * REACH;
      last = event.clientY;
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, [page, held]);
}
