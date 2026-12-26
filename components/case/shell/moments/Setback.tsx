'use client';

import { useMotionValue } from 'motion/react';
import { useEffect, useEffectEvent, useLayoutEffect } from 'react';

import { LampBeam, Paper, useStage } from '@/components/kit';

import { useView } from '../../useView';
import { Cover } from './Cover';
import './Setback.css';

const SHOWN_MS = 2000;

/** An accusation that did not hold: the light falls on the plate, where a stud drops out of its socket. */
export function Setback({ onDone }: { onDone: () => void }) {
  const { credibility } = useView();
  const { content } = useStage();
  const x = useMotionValue(0), y = useMotionValue(0);
  const spent = credibility === 0;

  useLayoutEffect(() => {
    const studs = content?.querySelector('.plate .studs')?.getBoundingClientRect(), stage = content?.getBoundingClientRect();
    if (!studs || !stage) return;
    x.set(studs.left + studs.width / 2 - stage.left);
    y.set(studs.top + studs.height / 2 - stage.top);
  }, [content, x, y]);

  const pass = useEffectEvent(onDone);
  useEffect(() => {
    if (spent) return; // how to go on from here has to be read
    const timer = setTimeout(() => pass(), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [spent]);

  return (
    <Cover onNext={onDone}>
      <LampBeam active x={x} y={y} />
      <Paper cut="chit" lift="high" role="status" className="setback">
        <b>{spent ? '没人再信你的话了' : '信誉少了一格'}</b>
        <p>{spent ? '先别急着拆穿。找到新的东西，或者问一次助手，信誉就能回到两格。' : `还剩 ${credibility} 格。用完就不能当面对质了。`}</p>
      </Paper>
    </Cover>
  );
}
