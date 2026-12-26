'use client';

import { InkButton, Stub, Stubs, TextButton } from '@/components/kit';
import type { CardView, Id, SuspectView } from '@/types/case';

import type { Limits } from './limits';
import type { Panel } from './usePanel';

interface ActionsProps {
  person: SuspectView;
  limits: Limits;
  /** The one that is folded down. */
  open?: Panel;
  /** Not now: somebody is still speaking. */
  dim: boolean;
  onPick: (panel: Panel) => void;
}

/** The four ways to go on, torn off at the lower edge of the page. */
export function Actions({ person: { topics }, limits, open, dim, onPick }: ActionsProps) {
  return (
    <Stubs dim={dim}>
      <Stub label="话题" active={open === 'topics'} fresh={topics.some(({ isNew }) => isNew)} onPress={() => onPick('topics')} />
      <Stub label="出示" disabledReason={limits.show} onPress={() => onPick('show')} />
      <Stub label="拆穿" tone="zhu" active={open === 'break'} disabledReason={limits.break} onPress={() => onPick('break')} />
      <Stub label="自由提问" onPress={() => onPick('ask')} />
    </Stubs>
  );
}

const NO_CARD = '先从卡片盘里抽一张';

interface ShowingProps {
  /** 他 or 她. */
  them: string;
  /** What was drawn from the tray. */
  card?: CardView;
  onLeave: () => void;
  onShow: (card: CardView) => void;
}

/** 出示, with the tray out. */
export function Showing({ them, card, onLeave, onShow }: ShowingProps) {
  return (
    <Stubs>
      <Stub label="算了" onPress={onLeave} />
      <Stub label={`给${them}看`} disabledReason={card ? undefined : NO_CARD} onPress={() => onShow(card!)} />
    </Stubs>
  );
}

interface ConfrontingProps {
  card?: CardView;
  /** Cards that this sentence has been held against before. */
  tried: Record<'wrong' | 'near', Id[]>;
  /** Why nobody can be confronted now. */
  limit?: string;
  /** It is happening. */
  inert: boolean;
  onLeave: () => void;
  onConfront: (card: CardView) => void;
}

/** 拆穿, with a sentence picked and the tray out. */
export function Confronting({ card, tried, limit, inert, onLeave, onConfront }: ConfrontingProps) {
  return (
    <div className="talk-duel" inert={inert}>
      <TextButton label="换一句" onPress={onLeave} />
      <InkButton
        label="当面对质"
        note={card && tried.near.includes(card.id) ? '方向对，还差点什么' : undefined}
        disabledReason={limit ?? (!card ? NO_CARD : tried.wrong.includes(card.id) ? '这两样对过了，对不上' : undefined)}
        onPress={() => onConfront(card!)}
      />
    </div>
  );
}
