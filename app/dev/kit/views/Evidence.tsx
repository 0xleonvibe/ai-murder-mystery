import { useRef, useState } from 'react';

import { Cord, Photo, Pin, Sheet, Slip, Spot, Stub, Stubs } from '@/components/kit';

import { Furniture, Picture, type ViewProps } from './parts';

const SPOTS = [['seen', 'top-[30%] left-[47%]'], ['taken', 'top-[72%] left-[21%]'], ['hidden', 'top-[44%] left-[13%]']] as const;

export function Evidence({ art, sample }: ViewProps) {
  const spot = useRef<HTMLElement>(null);
  const eyelet = useRef<HTMLElement>(null);
  const [round, setRound] = useState(0);
  return (
    <>
      <Picture asset={art.scenes?.sc_2} />
      <Pin ref={spot} className="top-[62%] left-[46%] tall:top-[23%] tall:left-[66%] short:top-[68%] short:left-[34%]" />
      {SPOTS.map(([state, place], i) => <span key={place} className={`absolute ${place}`}><Spot state={state} number={i + 1} /></span>)}
      <Slip title={sample.place} sub={sample.found} vertical level={1} className="absolute -top-2.5 left-1.5 z-4 short:left-[calc(var(--rail-l)+6px)]" />
      <Sheet
        key={round}
        label="新证物"
        stock="kraft"
        eyeletRef={eyelet}
        footer={(
          <Stubs>
            <Stub label="细看" onPress={() => undefined} />
            <Stub label="收进卷宗" tone="zhu" onPress={() => setRound(now => now + 1)} />
          </Stubs>
        )}
      >
        {/* The words run round the photograph. The tall tag has them one below the other. */}
        <div className="flow-root wide:flex wide:flex-col wide:gap-3">
          <Photo asset={art.evidence?.ev_01} tone="print" tilt={-1.2} className="float-left mt-1 mr-4 mb-2 max-h-60 w-[44%] wide:m-0 wide:w-full" />
          <h2 className="woodtype text-[34px] leading-tight text-balance wide:-order-1 wide:text-center wide:text-[46px]">{sample.evidence}</h2>
          <p className="mt-1.5 text-body font-semibold">{sample.brief}</p>
        </div>
        <p className="mt-3 hidden border-t border-ink/40 pt-2 text-small font-bold text-ink-soft wide:block"><b className="mr-3 text-print-type">取自</b>{sample.place}</p>
      </Sheet>
      <Cord from={spot} to={eyelet} />
      <Furniture at="map" />
    </>
  );
}
