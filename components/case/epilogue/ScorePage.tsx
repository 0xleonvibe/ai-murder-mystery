'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { bringIntoView, SheetHead, Stamp, Tied, useStage, Words } from '@/components/kit';
import { audio } from '@/lib/client/audio';
import type { ScoreView } from '@/types/case';

import { useView } from '../useView';
import './ScorePage.css';
import { useSequence } from './useSequence';

const LEAD_IN_MS = 420, ROW_MS = 190, TOTAL_MS = 380, RANK_MS = 520, REST_MS = 700;

const CAPS: Record<NonNullable<ScoreView['cap']>, string> = { misjudged: '指错过人，最高 B', retried: '重来过，最高 B', revealed: '先看了真相，记作 C' };

interface ScorePageProps {
  /** It has been added up before: everything is there at once. */
  read: boolean;
  onRead: () => void;
}

/** The bill: typed line by line, added up, and stamped with the rank. Below it, what was never found. */
export function ScorePage({ read, onRead }: ScorePageProps) {
  const { epilogue } = useView();
  const { reducedMotion } = useStage();
  const truth = epilogue?.truth;
  const parts = truth?.score.parts ?? [];
  const [wasRead] = useState(read);
  const { at, finish } = useSequence([LEAD_IN_MS, ...parts.slice(1).map(() => ROW_MS), TOTAL_MS, RANK_MS, REST_MS], !wasRead);
  const step = wasRead ? parts.length + 3 : at;
  const isAdded = step > parts.length, isRanked = step > parts.length + 1, isDone = step > parts.length + 2;
  useEffect(() => { if (at > 0 && at <= parts.length + 1) audio.play(at > parts.length ? 'record' : 'type'); }, [at, parts.length]);
  const sum = useRef<HTMLDivElement>(null);
  useEffect(() => { if (isAdded && sum.current) bringIntoView(sum.current, 'smooth'); }, [isAdded]);
  const report = useEffectEvent(onRead);
  useEffect(() => { if (isDone) report(); }, [isDone]);
  if (!truth) return null;
  const { score: { total, rank, cap }, missed } = truth;
  return (
    <article className="score" onClick={isDone ? undefined : finish}>
      <SheetHead title="评分" className="mb-2" />
      <dl>
        {parts.map(({ label, got, max, reason }, i) => (
          <div key={label} data-shown={i < step || undefined}>
            <dt>{label}</dt>
            <dd data-short={got < max || undefined}><b>{String(got).replace('-', '−')}</b>{max > 0 && <small>／{max}</small>}</dd>
            {reason && <dd className="score-reason"><Tied text={reason} /></dd>}
          </div>
        ))}
        <div className="score-total" data-shown={isAdded || undefined}>
          <dt>总分</dt>
          <dd><b className="woodtype">{total}</b></dd>
        </div>
      </dl>
      <div ref={sum} className="score-rank">
        {cap && <p data-shown={isRanked || undefined}>{CAPS[cap]}</p>}
        {isRanked && <Stamp kind={`rank-${rank}`} animate={!reducedMotion && !wasRead} className="absolute -right-1 -bottom-2.5" />}
      </div>
      <section className="score-missed" data-shown={isDone || undefined}>
        <h2>漏掉的证物{missed.length > 0 && <small>{missed.length} 件</small>}</h2>
        {missed.length
          ? <ul>{missed.map(({ id, title, where }) => <li key={id}><b><Words text={title} /></b><span><Words text={where} /></span></li>)}</ul>
          : <p>一件都没漏。</p>}
      </section>
    </article>
  );
}
