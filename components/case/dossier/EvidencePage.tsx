'use client';

import { useEffect, useRef, type Ref } from 'react';

import { CardFace, Paper, Pin, ScrollFade, Stamp, TextButton, Tied, useStage, Words } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import type { CardView, EvidenceView, Id } from '@/types/case';

import { useView } from '../useView';
import { Blank } from './Blank';
import { centre } from './centre';
import './EvidencePage.css';
import { PageHead } from './PageHead';

/** 证物: a wall of tags, and what was concluded from them. `focus` may be one of the conclusions. */
export function EvidencePage({ focus, unseen }: { focus?: Id; unseen: readonly Id[] }) {
  const { evidence, facts, assets } = useView();
  const { go } = useNav();
  const { layout, size, reducedMotion } = useStage();
  const slips = useRef<HTMLUListElement>(null);
  const isNarrow = layout === 'tall' && size === 'compact';
  const unfinished = evidence.filter(isUnfinished).length;
  return (
    <div className="tag-page">
      <section>
        <PageHead title="证物" note={evidence.length ? `${evidence.length} 件${unfinished ? `，${unfinished} 件还有细处没看` : ''}` : undefined}>
          {/* On a narrow page they are at the end of a long wall. */}
          {isNarrow && facts.length > 0 && <TextButton label="看结论" onPress={() => centre(slips.current?.firstElementChild ?? null, reducedMotion ? 'auto' : 'smooth')} />}
        </PageHead>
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
      </section>
      {facts.length > 0 && <Conclusions ref={slips} facts={facts} focus={focus} isRow={layout === 'tall' && !isNarrow} />}
    </div>
  );
}

const isUnfinished = ({ points }: EvidenceView): boolean => points.some(({ text }) => text === undefined);

function Conclusions({ ref, facts, focus, isRow }: { ref: Ref<HTMLUListElement>; facts: CardView[]; focus?: Id; isRow: boolean }) {
  const slips = <ul ref={ref} className="dossier-proven-slips">{facts.map(fact => <Conclusion key={fact.id} fact={fact} isSought={fact.id === focus} />)}</ul>;
  return (
    <section className="dossier-proven">
      <PageHead title="结论" note={`${facts.length} 条`} />
      {isRow ? <ScrollFade axis="x">{slips}</ScrollFade> : slips}
    </section>
  );
}

function Conclusion({ fact, isSought }: { fact: CardView; isSought: boolean }) {
  const item = useRef<HTMLLIElement>(null);
  useEffect(() => { if (isSought) centre(item.current); }, [isSought]);
  return (
    <li ref={item}>
      <Paper cut="slip" className="dossier-proven-slip" data-sought={isSought || undefined}>
        <h3><Words text={fact.title} /></h3>
        <p><Tied text={fact.brief} /></p>
        <Stamp kind="concluded" />
      </Paper>
    </li>
  );
}
