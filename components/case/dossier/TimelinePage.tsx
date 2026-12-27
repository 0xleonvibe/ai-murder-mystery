'use client';

import type { CSSProperties } from 'react';

import { Paper, SheetHead, TextButton, Tied } from '@/components/kit';
import { Timeline } from '@/components/shared/Timeline';
import { useNav } from '@/lib/client/nav';
import type { CardView, Id } from '@/types/case';

import { Replay } from '../cutscene/Replay';
import { useView } from '../useView';
import { sought } from './sought';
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
  return (
    <section>
      <SheetHead title="时间线" note={moments.some(({ claimed }) => claimed.length) ? undefined : '问出谁几点在哪，会排进来'} size="head" level={2}>
        <span className="flex gap-3.5">
          {view.pastCutscenes.map(({ stage }) => <TextButton key={stage} label={CUTSCENES[stage]} onPress={() => openLayer(AGAIN + stage)} />)}
        </span>
      </SheetHead>
      {again && <Replay stage={again} onDone={() => closeLayer(AGAIN + again)} />}
      <Timeline
        hours={moments.map(({ at, time, since, known, claimed }) => ({
          key: at,
          time,
          since,
          event: known.length > 0 && known.map(text => <p key={text}><Tied text={text} /></p>),
          claims: claimed.length > 0 && <Claims cards={claimed} focus={focus} />,
        }))}
      />
    </section>
  );
}

function Claims({ cards, focus }: { cards: CardView[]; focus?: Id }) {
  return (
    <ul className="moment-claims">
      {cards.map(({ id, title, brief, broken }) => (
        <li key={id} ref={id === focus ? sought : undefined} style={{ '--letters': title.length } as CSSProperties}>
          <Paper cut="strip" className="moment-claim" data-sought={id === focus || undefined}>
            <b>{brief}</b>
            {broken ? <s className="struck"><Tied text={title} /></s> : <Tied text={title} />}
          </Paper>
        </li>
      ))}
    </ul>
  );
}
