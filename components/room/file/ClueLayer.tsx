'use client';

import { InkButton, Layer } from '@/components/kit';
import { cluesOf, isSecret, pictureOf } from '@/lib/client/classic/clues';
import { readClue, readMessage, type Clue } from '@/lib/client/classic/messages';
import { useSections } from '@/lib/client/classic/nav';
import { canTalk } from '@/lib/client/classic/phases';
import { present, useBusy, useLive, useRoom } from '@/lib/client/classic/store';

import { ClueText } from './ClueText';

const NAME = 'clue:';

/** One tag, taken up from wherever it lay: the case file, the place where it was found, or the table. */
export function ClueLayer() {
  const { layers, closeLayer, go } = useSections();
  const layer = layers.find(name => name.startsWith(NAME));
  const view = useRoom();
  const found = useClue(layer?.slice(NAME.length));
  const busy = useBusy('present');
  if (!found || !layer) return <Layer open={false} title="" onClose={() => undefined}>{null}</Layer>;

  const { clue, canShow } = found;
  const show = async () => {
    if (!(await present(clue.id))) return;
    closeLayer(layer);
    go('table');
  };
  return (
    <Layer
      open
      title={clue.title}
      onClose={() => closeLayer(layer)}
      footer={canShow && canTalk(view.room.currentPhase) && <div className="px-4 pb-2 pt-1"><InkButton label={busy ? '正在放上桌' : '放到桌上'} note="所有人都会看见，收不回来" onPress={() => void show()} /></div>}
    >
      <ClueText text={clue.text} picture={pictureOf(view, clue)} note={[clue.place && `在${clue.place}找到`, found.note].filter(Boolean).join('，')} />
    </Layer>
  );
}

interface Found {
  clue: Clue;
  note: string;
  /** Nobody else has seen it. */
  canShow: boolean;
}

/** By the id of a clue. One that has only just been laid on the table is known from the message about it. */
function useClue(id: string | undefined): Found | undefined {
  const view = useRoom();
  const live = useLive();
  if (!id) return undefined;
  const own = cluesOf(view).find(clue => clue.id === id);
  if (own) {
    const canShow = isSecret(view, id);
    return { clue: readClue(own), canShow, note: canShow ? '只有你知道' : '大家都知道' };
  }
  const message = [...view.room.groupChatHistory, ...live].find(other => (other.clueId ?? other.id) === id);
  const entry = message && readMessage(message, view);
  return entry?.kind === 'clue' ? { clue: entry.clue, canShow: false, note: entry.shownBy ? `${entry.shownBy}拿出来的` : '大家都知道' } : undefined;
}
