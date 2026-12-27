'use client';

import { useRef, type Ref } from 'react';

import { bringIntoView, CardFace, Paper, Pin, ScrollFade, SheetHead, Stamp, TextButton, Tied, useStage, Words } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import type { CardView, EvidenceView, Id } from '@/types/case';

import { useView } from '../useView';
import { Blank } from './Blank';
import './EvidencePage.css';
import { sought } from './sought';

/** 证物: a wall of tags, and what was concluded from them. `focus` may be one of the conclusions. */
export function EvidencePage({ focus, unseen }: { focus?: Id; unseen: readonly Id[] }) {
  const { evidence, facts, assets } = useView();
  const { go } = useNav();
  const { layout, size } = useStage();
  const conclusions = useRef<HTMLElement>(null);
  const isNarrow = layout === 'tall' && size === 'compact';
  const unfinished = evidence.filter(isUnfinished).length;
  return (
    <div className="tag-page dossier-columns">
      <ScrollFade className="tag-page-wall dossier-column">
        <SheetHead title="证物" note={evidence.length ? `${evidence.length} 件${unfinished ? `，${unfinished} 件还有细处没看` : ''}` : undefined} size="head" level={2}>
          {/* On a narrow page they are at the end of a long wall. */}
          {isNarrow && facts.length > 0 && <TextButton label="看结论" onPress={() => bringIntoView(conclusions.current, 'smooth', 'start')} />}
        </SheetHead>
        {evidence.length === 0 && (
          <Blank title="还没有证物" text="去「地图」挑一个地方进去，画面里偶尔闪一下的都点开看看。能带走的，会挂到这一页上。" action={{ label: '打开地图', onPress: () => go('map') }} />
        )}
        <ul className="tag-wall">
          {evidence.map(card => (
            <li key={card.id}>
              <CardFace card={card} asset={assets?.evidence[card.id]} size="tray" fresh={unseen.includes(card.id)} onPress={() => go('file', { tab: 'evidence', id: card.id })} />
              <Pin className="tag-pin" />
              {isUnfinished(card) && <i className="tag-ring"><span className="sr-only">还有细处没看</span></i>}
            </li>
          ))}
        </ul>
      </ScrollFade>
      {facts.length > 0 && <Conclusions ref={conclusions} facts={facts} focus={focus} isRow={layout === 'tall' && !isNarrow} />}
    </div>
  );
}

const isUnfinished = ({ points }: EvidenceView): boolean => points.some(({ text }) => text === undefined);

function Conclusions({ ref, facts, focus, isRow }: { ref: Ref<HTMLElement>; facts: CardView[]; focus?: Id; isRow: boolean }) {
  const slips = (
    <ul className="proven-slips">
      {facts.map(({ id, title, brief }) => (
        <li key={id} ref={id === focus ? sought : undefined}>
          <Paper cut="slip" className="proven-slip" data-sought={id === focus || undefined}>
            <h3><Words text={title} /></h3>
            <p><Tied text={brief} /></p>
            <Stamp kind="concluded" className="proven-stamp" />
          </Paper>
        </li>
      ))}
    </ul>
  );
  return (
    <ScrollFade className="proven dossier-column">
      <section ref={ref}>
        <SheetHead title="结论" note={`${facts.length} 条`} size="head" level={2} />
        {isRow ? <ScrollFade axis="x" className="proven-row">{slips}</ScrollFade> : slips}
      </section>
    </ScrollFade>
  );
}
