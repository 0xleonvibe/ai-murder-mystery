'use client';

import { useRef } from 'react';

import { feedback, Paper, Pin, useStage, Wheels } from '@/components/kit';
import { addressOf, canShare, copyAndTell, isOnlyHere, share } from '@/components/shared/invite';
import { Phrases } from '@/components/shared/Phrases';
import { QrCode } from '@/components/shared/QrCode';
import { RoomAddress } from '@/components/shared/RoomAddress';
import { MAX_DETECTIVES } from '@/lib/limits';
import { numeral } from '@/lib/numerals';

/** How the others get in: the code as it has to be set on their lock, and the address to scan or to send. */
export function Invitation({ code, title }: { code: string; title: string }) {
  const { remark } = useStage();
  const plaque = useRef<HTMLDivElement>(null);
  const shares = canShare(), onlyHere = isOnlyHere();

  const send = async () => {
    feedback('tap');
    if (shares) return share(code, title);
    const told = await copyAndTell(code);
    if (plaque.current) remark(told, plaque.current);
  };

  return (
    <>
      <div ref={plaque} className="plaque brass">
        <span className="plaque-label">房间码</span>
        <Wheels code={code} className="plaque-code" />
        <button type="button" className="plaque-send" onClick={() => void send()}>{shares ? '分享' : '复制'}</button>
      </div>
      <Paper cut="chit" className="invite">
        <Pin className="invite-pin" />
        <div className="invite-code"><QrCode text={addressOf(code)} label="这个房间的二维码" /></div>
        <div className="invite-text">
          <p><Phrases text={onlyHere ? '本机网址，别人打不开。' : '对着扫一扫，就能进来。'} /></p>
          {!shares && <RoomAddress code={code} className="invite-address" />}
          <p className="invite-more"><Phrases text={onlyHere ? '约人之前，改用局域网网址。' : `最多${numeral(MAX_DETECTIVES)}人。查到一半也能进来。`} /></p>
        </div>
      </Paper>
    </>
  );
}
