'use client';

import { useEffect, useState } from 'react';

import { BrassButton, Paper, Sprite, Tied } from '@/components/kit';
import { useCast } from '@/lib/client/classic/cast';
import { useRoom } from '@/lib/client/classic/store';

import { NextPhaseButton, useNextPhase } from '../shell/NextPhase';
import { Picture } from '../shell/Picture';
import { useWait } from '../shell/use-wait';
import { Booklet } from './Booklet';
import './script.css';

/** 剧本: who this player is and what nobody else may know. */
export function Script() {
  const { yourCharacter, room } = useRoom();
  const you = useCast().find(person => person.isYou);
  const [open, setOpen] = useOpen();
  if (!yourCharacter) return null;
  return (
    <>
      <Picture className="classic-script-figure"><Sprite sprites={you?.portrait && { neutral: you.portrait }} align="aside" /></Picture>
      <Booklet character={yourCharacter} open={open} onOpen={setOpen} />
      <div className="classic-script-keys">
        <BrassButton icon="lamp" label={open === 'laid' ? '合上' : '摊开读'} active={open === 'laid'} onPress={() => setOpen(open === 'laid' ? 'shut' : 'laid')} />
        {room.currentPhase === 'READING' && <WhenRead />}
      </div>
    </>
  );
}

/** What comes after reading: the host begins, and the others are told whom they wait for. */
function WhenRead() {
  const isHost = useNextPhase() !== undefined;
  const wait = useWait('开场', '读完了就');
  if (isHost) return <NextPhaseButton className="short:px-2" />;
  return <Paper cut="chit" role="status" className="classic-script-wait"><Tied text={`${wait}，也可以先翻翻案卷。`} /></Paper>;
}

/** `held`: only for as long as a finger holds it. `laid`: until it is closed. */
export type Open = 'shut' | 'held' | 'laid';

/** Whoever puts the tablet away or turns to another page leaves a closed script behind. */
function useOpen(): [Open, (open: Open) => void] {
  const [open, setOpen] = useState<Open>('shut');
  useEffect(() => {
    if (open === 'shut') return;
    const shut = () => { if (document.hidden) setOpen('shut'); };
    document.addEventListener('visibilitychange', shut);
    return () => document.removeEventListener('visibilitychange', shut);
  }, [open]);
  return [open, setOpen];
}
