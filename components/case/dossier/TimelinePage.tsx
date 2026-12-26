'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

import { Paper, Pin, TextButton, Tied } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import type { Id } from '@/types/case';

import { Replay } from '../cutscene/Replay';
import { useView } from '../useView';
import { centre } from './centre';
import { PageHead } from './PageHead';
import { momentsOf } from './timeline';
import './TimelinePage.css';

/** Layers of this page: a cutscene that is watched again. */
const AGAIN = 'again:';
const CUTSCENES = { prologue: '重看序幕', interlude: '重看幕间' } as const;

/** 时间线: what everybody knows and what somebody claims, along one cord. Where they disagree, it does not say so. */
export function TimelinePage({ focus }: { focus?: Id }) {
  const view = useView();
  const moments = momentsOf(view);
  const { layers, openLayer, closeLayer } = useNav();
  const again = view.pastCutscenes.find(({ stage }) => layers.includes(AGAIN + stage))?.stage;
  const sought = useRef<HTMLLIElement>(null);
  useEffect(() => centre(sought.current), [focus]);
  return (
    <section>
      <PageHead title="时间线" note={moments.some(({ claimed }) => claimed.length) ? undefined : '问出谁几点在哪，会排进来'}>
        <div className="timeline-again">
          {view.pastCutscenes.map(({ stage }) => <TextButton key={stage} label={CUTSCENES[stage]} onPress={() => openLayer(AGAIN + stage)} />)}
        </div>
      </PageHead>
      {again && <Replay stage={again} onDone={() => closeLayer(AGAIN + again)} />}
      <ol className="timeline-hours" data-worded={moments.some(({ time }) => time.length > '21:30'.length) || undefined}>
        {moments.map(({ at, time, since, known, claimed }) => (
          <li key={at} ref={claimed.some(({ id }) => id === focus) ? sought : undefined} className="timeline-hour" style={{ '--since': since } as CSSProperties}>
            <Paper cut="chit" className="timeline-hour-time"><Pin className="timeline-hour-pin" /><time>{time}</time></Paper>
            {known.length > 0 && <ul className="timeline-hour-known">{known.map(text => <li key={text}><Tied text={text} /></li>)}</ul>}
            {claimed.length > 0 && (
              <ul className="timeline-hour-claims">
                {claimed.map(({ id, title, brief, broken }) => (
                  <li key={id} style={{ '--letters': title.length } as CSSProperties}>
                    <Paper cut="strip" className="timeline-hour-claim" data-sought={id === focus || undefined}>
                      <b>{brief}</b>
                      {broken ? <s className="struck"><Tied text={title} /></s> : <Tied text={title} />}
                    </Paper>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
