'use client';

import { useEffect, useRef } from 'react';

import { bringIntoView, feedback, Photo, Tied, Words } from '@/components/kit';

import { useView } from '../useView';
import './ReplayPage.css';
import type { Replay } from './useReplay';

/** 真相回放: what really happened, in order. Entry after entry is lit; a tap on one goes there. */
export function ReplayPage({ replay }: { replay: Replay }) {
  const { epilogue, scenes, assets } = useView();
  const entries = epilogue?.truth?.replay ?? [];
  const { at, reached, state, pause, jump } = replay;
  const current = useRef<HTMLLIElement>(null);
  useEffect(() => { if (current.current) bringIntoView(current.current, 'smooth'); }, [at]);
  // Whoever scrolls wants to read on their own.
  const onScroll = () => { if (state === 'playing') pause(); };
  return (
    <ol className="replay" onTouchMove={onScroll} onWheel={onScroll}>
      {entries.map(({ time, text, sceneId }, i) => {
        const told = i <= reached;
        const place = scenes.find(({ id }) => id === sceneId)?.name;
        return (
          <li key={i} ref={i === at ? current : undefined} data-told={told || undefined} data-now={i === at || undefined}>
            <button type="button" aria-current={i === at ? 'step' : undefined} onClick={() => { feedback('tap'); jump(i); }}>
              <span className="replay-photo"><Photo small asset={told && sceneId ? assets?.scenes[sceneId] : undefined} tilt={i % 2 ? 1.6 : -1.8} className="h-full [--border:4px]" /></span>
              <span className="replay-when"><b className="printed">{time}</b>{told && place && <small><Words text={place} /></small>}</span>
              <span className="replay-text"><Tied text={text} /></span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
