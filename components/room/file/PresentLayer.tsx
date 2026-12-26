'use client';

import { useState } from 'react';

import { CardTray, InkButton, Layer, Tied, Words } from '@/components/kit';
import { secretsOf } from '@/lib/client/classic/clues';
import { readClue } from '@/lib/client/classic/messages';
import { useSections } from '@/lib/client/classic/nav';
import { present, useBusy, useRoom } from '@/lib/client/classic/store';
import type { CardView, ImageAsset } from '@/types/case';

import { ClueText } from './ClueText';

/** 出示: the tags nobody else knows of, in a tray. The one that is drawn can be read, and laid on the table. */
export function PresentLayer() {
  const view = useRoom();
  const { layers, closeLayer } = useSections();
  const [picked, setPicked] = useState<string>();
  const busy = useBusy('present');

  const clues = secretsOf(view).map(readClue);
  const drawn = clues.find(({ id }) => id === picked) ?? (clues.length === 1 ? clues[0] : undefined);
  const assets: Record<string, ImageAsset> = {};
  for (const { id, picture } of clues) if (picture) assets[id] = picture;
  const show = async () => {
    if (drawn && await present(drawn.id)) closeLayer('present');
  };

  return (
    <Layer
      open={layers.includes('present') && clues.length > 0}
      title="拿哪一条出来？"
      onClose={() => closeLayer('present')}
      footerBeside
      footer={
        <>
          <CardTray cards={clues.map(({ id, title, text }): CardView => ({ id, kind: 'evidence', title, brief: text }))} assets={assets} selected={drawn ? [drawn.id] : []} onSelect={([id]) => setPicked(id)} />
          <div className="px-4 pb-2 pt-3">
            <InkButton label={busy ? '正在放上桌' : '放到桌上'} note="所有人都会看见，收不回来" disabledReason={drawn ? undefined : '先抽一条出来'} onPress={() => void show()} />
          </div>
        </>
      }
    >
      {drawn
        ? <div key={drawn.id} className="classic-present-clue"><h3 className="woodtype classic-clue-title"><Words text={drawn.title} /></h3><ClueText text={drawn.text} note={drawn.place ? `在${drawn.place}找到，只有你知道` : '只有你知道'} /></div>
        : <p className="text-body font-semibold"><Tied text="这些只有你一个人知道。抽一条看看，想好了再放到桌上。" /></p>}
    </Layer>
  );
}
