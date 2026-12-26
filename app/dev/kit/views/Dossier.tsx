import { useState } from 'react';

import { CardFace, Sheet, Tabs } from '@/components/kit';

import { CARDS } from '../samples';
import { Furniture, Picture, type ViewProps } from './parts';

const TABS = [{ id: 'evidence', label: '证物', count: 8 }, { id: 'statement', label: '证词', count: 12, fresh: true }, { id: 'people', label: '人物' }, { id: 'time', label: '时间线' }];

export function Dossier({ art }: ViewProps) {
  const [tab, setTab] = useState('evidence');
  return (
    <>
      <Picture asset={art.scenes?.sc_4} />
      <Sheet label="卷宗" stock="form" spread tabs={<Tabs label="卷宗分类" tabs={TABS} current={tab} onSelect={setTab} />}>
        <div className="@container flex flex-wrap items-end justify-center gap-x-3 gap-y-7 py-3 regular:gap-x-5">
          {CARDS.map(card => <CardFace key={card.id} card={card} asset={art.evidence?.[card.id]} size="tray" fresh={card.id === 'ev_03'} onPress={() => undefined} />)}
        </div>
      </Sheet>
      <Furniture at="dossier" />
    </>
  );
}
