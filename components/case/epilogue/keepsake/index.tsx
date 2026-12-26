'use client';

import { useRouter } from 'next/navigation';

import { Art, InkButton, Lamp, Sheet, Stub, Stubs, Tied } from '@/components/kit';
import { useNextGame } from '@/components/shared/useNextGame';

import { useView } from '../../useView';
import './Keepsake.css';
import { canShare, useCard } from './useCard';

/** The end: a picture of the closed file to show to friends, and the way out. */
export function Keepsake() {
  const { roomId, assets, case: { title }, nextGameBy } = useView();
  const router = useRouter();
  const card = useCard();
  const nextGame = useNextGame(roomId, nextGameBy);
  // Closing the menu without choosing anybody is not a mistake.
  const share = () => { if (canShare(card)) void navigator.share({ files: [card.file], title: `提灯问案：${title}` }).catch(() => {}); };

  return (
    <>
      {assets && <Art asset={assets.keyart} blur dim={0.35} />}
      <Lamp scenic size="100%" className="keepsake-lamp" />
      <div className="keepsake-table">
        {card
          // eslint-disable-next-line @next/next/no-img-element -- made here, and meant to be saved
          ? <img src={card.src} alt={`《${title}》的结案卡片`} className="keepsake-card" onContextMenu={event => event.stopPropagation()} />
          : <Lamp busy level={2} size={150} />}
      </div>
      <Sheet
        label="留个纪念"
        className="keepsake"
        footer={(
          <Stubs>
            <Stub {...nextGame} note="从头查起" />
            <Stub label="回首页" note="换个案子" onPress={() => router.push('/')} />
          </Stubs>
        )}
      >
        {canShare(card)
          ? <InkButton label="给朋友看" onPress={share} />
          : <p className="keepsake-hint"><Tied text={card === null ? '卡片没画出来。案卷还在，随时可以翻回去看。' : '按住这张卡片，存进相册，发给朋友看。上面没有答案。'} /></p>}
      </Sheet>
    </>
  );
}
