'use client';

import { feedback, Icon, Layer, Stub, Stubs } from '@/components/kit';
import { addressOf, canShare, copyAndTell, isOnlyHere, share } from '@/components/shared/invite';
import { Phrases } from '@/components/shared/Phrases';
import { QrCode } from '@/components/shared/QrCode';
import { RoomAddress } from '@/components/shared/RoomAddress';
import { notify } from '@/lib/client/feed';

/** On the plate: the code of the room, which opens everything there is to say about it. */
export function InviteKey({ code, onPress }: { code: string; onPress: () => void }) {
  return (
    <button type="button" className="classic-invite-key" aria-label={`房间码 ${code}，请人入局`} onClick={() => { feedback('tap'); onPress(); }}>
      <span>房间码</span><b>{code}</b><Icon name="share" className="ml-auto" />
    </button>
  );
}

interface InviteLayerProps {
  open: boolean;
  onClose: () => void;
  code: string;
  /** Of the case, for the message to a friend. */
  title: string;
}

/** Three ways to call somebody to the table: a picture to scan, a code to set on the lock, an address to send. */
export function InviteLayer({ open, onClose, code, title }: InviteLayerProps) {
  const copy = async () => notify(await copyAndTell(code));
  return (
    <Layer
      open={open}
      onClose={onClose}
      title="请人入局"
      className="classic-invite-layer"
      footer={
        <Stubs>
          {canShare() && <Stub label="发给朋友" onPress={() => void share(code, title)} />}
          <Stub label="复制网址" onPress={() => void copy()} />
        </Stubs>
      }
    >
      <div className="classic-invite">
        <div className="classic-invite-code"><QrCode text={addressOf(code)} label="扫一扫入局" /></div>
        <div className="classic-invite-text">
          <p className="text-body"><Phrases text={isOnlyHere() ? '本机网址，别人打不开。约人之前，改用电脑的局域网网址。' : '扫一扫就能坐下。也可以在首页的锁上拨出：'} /></p>
          <p className="classic-invite-letters">{code}</p>
          <RoomAddress code={code} className="text-body text-ink-soft" />
        </div>
      </div>
    </Layer>
  );
}
