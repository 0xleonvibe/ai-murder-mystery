import { useState } from 'react';

import { Plate, Rail } from '@/components/kit';
import type { ImageAsset } from '@/types/case';

import type { Art } from '../KitGallery';
import type { Sample } from '../samples';

export interface ViewProps {
  art: Art;
  sample: Sample;
}

export const NAV = [
  { id: 'map', label: '地图' }, { id: 'interview', label: '问话' }, { id: 'dossier', label: '卷宗', fresh: true }, { id: 'deduce', label: '推理' }, { id: 'assistant', label: '助手' },
];

/** Navigation and plate, as on every screen of an investigation. The settings key costs a stud, to see one go out. */
export function Furniture({ at, status }: { at: string; status?: string }) {
  const [current, setCurrent] = useState(at);
  const [credibility, setCredibility] = useState(4);
  return (
    <>
      <Plate credibility={credibility} progress={0.62} status={status} onSettings={() => setCredibility(now => (now === 0 ? 5 : now - 1))} />
      <Rail items={NAV} current={current} onGo={setCurrent} />
    </>
  );
}

/** Stands in for <Art> and <Sprite>, which have a page of their own. */
export function Picture({ asset, figure }: { asset?: ImageAsset; figure?: ImageAsset }) {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element -- placeholder */}
      {asset && <img src={figure ? (asset.blur ?? asset.src) : asset.src} alt="" className="size-full object-cover" />}
      {/* eslint-disable-next-line @next/next/no-img-element -- placeholder */}
      {figure && <img src={figure.src} alt="" className="absolute bottom-0 left-1/2 h-[104%] max-w-none -translate-x-1/2 wide:left-[38%] short:left-[32%] tall:bottom-[24%] tall:h-[74%]" />}
      <div className="absolute inset-0 bg-linear-to-b from-night/50 via-transparent via-40% to-night/85" />
    </div>
  );
}
