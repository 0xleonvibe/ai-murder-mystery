import { useState } from 'react';

import { KeyRow, Slider, Switch } from '@/components/kit';

const SIZES = [{ value: 0.9, label: '小' }, { value: 1, label: '标准' }, { value: 1.15, label: '大' }, { value: 1.3, label: '特大' }];

/** The brass controls, as a panel of settings has them. */
export function Settings() {
  const [music, setMusic] = useState(0.7);
  const [sounds, setSounds] = useState(0.35);
  const [size, setSize] = useState(1);
  const [still, setStill] = useState(false);
  const [spots, setSpots] = useState(true);
  return (
    <div className="grid gap-3">
      <Slider label="音乐" value={music} onChange={setMusic} />
      <Slider label="音效" value={sounds} onChange={setSounds} />
      <KeyRow label="字号" options={SIZES} value={size} onChange={setSize} />
      <Switch label="减少动态" note="画面直接到位，不闪不晃" on={still} onChange={setStill} />
      <Switch label="可疑处常亮" on={spots} onChange={setSpots} />
    </div>
  );
}
