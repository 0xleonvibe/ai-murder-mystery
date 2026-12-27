'use client';

import { Paper, ScrollFade, TextButton, Tied, Words } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import type { DeductionView, Id } from '@/types/case';

import { useView } from '../useView';
import './Conclusion.css';

/** What the question came to. It is in the file as well. */
export function Conclusion({ fact, next }: { fact?: DeductionView['fact']; next?: Id }) {
  const { canAdvance } = useView();
  const { go } = useNav();
  const wayOn = next ? { label: '下一个疑问', onPress: () => go('board', { id: next }) }
    : canAdvance ? { label: '回地图，往下走', onPress: () => go('map') }
      : { label: '在卷宗里看', onPress: () => go('file', { tab: 'evidence', id: fact?.id }) };
  return (
    <Paper cut="slip" lift="high" className="outcome-slip">
      <p className="printed">结论</p>
      <h3 className="woodtype text-head">{fact && <Words text={fact.title} />}</h3>
      <ScrollFade><p className="text-body font-semibold">{fact && <Tied text={fact.text} />}</p></ScrollFade>
      <TextButton {...wayOn} className="outcome-next" />
    </Paper>
  );
}
