import { useState } from 'react';

import { BrassButton, InkButton, LockWheels, Paper, Rule, Shelf, Slip, Toast } from '@/components/kit';
import type { ThemeKey } from '@/types/case';

import type { ViewProps } from './parts';

export function Home({ art, sample }: ViewProps) {
  const [current, setCurrent] = useState(1);
  const [code, setCode] = useState('K7');
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);
  const pictures = [art.scenes?.sc_1, art.keyart, art.scenes?.sc_3, art.scenes?.sc_4];
  const themes: ThemeKey[] = ['tutorial', 'storm', 'tang', 'shanghai'];
  const names = [sample.nextCase, sample.case, '占位案三', '占位案四'];
  const volumes = themes.map((theme, i) => ({ id: theme, theme, title: names[i], art: pictures[i], rank: i === 0 ? 'A' as const : i === 3 ? 'S' as const : undefined }));
  return (
    <>
      <Shelf volumes={volumes} current={current} onTurn={setCurrent} />
      <Slip key={current} title={volumes[current].title} sub={sample.caseSub} vertical size="large" level={1} className="pointer-events-none absolute -top-3 right-[56px] wide:right-[168px] short:right-[432px]" />
      <Paper lift="high" className="absolute inset-x-3 bottom-[76px] px-5 pt-4 pb-2 wide:left-auto wide:right-[168px] wide:bottom-7 wide:w-[372px] short:left-auto short:right-[76px] short:bottom-3 short:w-[340px] tall:regular:mx-auto tall:regular:max-w-[560px]">
        <p className="printed flex justify-between"><span>占位年代</span><span>占位地点</span></p>
        <Rule className="my-2" />
        <p className="text-body font-semibold short:hidden">占位简介，交代时间、地点与悬念，两三行以内，不透露案情。</p>
        <p className="my-2 flex gap-4 text-small font-bold text-ink-soft"><span><b className="mr-1.5 text-print-type">难度</b>中</span><span><b className="mr-1.5 text-print-type">时长</b>九十分</span></p>
        <InkButton label="继续调查" onPress={() => setNotice({ id: String(Date.now()), text: '沈探长走进了书房' })} className="-mx-3 w-[calc(100%+24px)]" />
      </Paper>
      <div className="absolute inset-x-0 bottom-0 z-5 wide:right-auto wide:bottom-7 wide:left-[156px] wide:w-[400px] short:right-auto short:bottom-3 short:left-20 short:w-[290px] tall:regular:mx-auto tall:regular:max-w-[560px]"><LockWheels value={code} onChange={setCode} onSubmit={value => setNotice({ id: value, text: `没有找到房间 ${value}` })} /></div>
      <BrassButton icon="settings" aria-label="设置" onPress={() => undefined} className="absolute top-3.5 left-11 z-5 wide:right-6 wide:left-auto" />
      <Toast notice={notice} onDone={() => setNotice(null)} />
    </>
  );
}
