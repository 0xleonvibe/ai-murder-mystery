import { useState } from 'react';

import { CardTray, Field, Layer, Option, Rule, Sheet, Stamp, Stitches, Stub, Stubs, TextButton } from '@/components/kit';
import { cn } from '@/lib/utils';

import { CARDS } from '../samples';
import { Furniture, Picture, type ViewProps } from './parts';

export function Interview({ art, sample }: ViewProps) {
  const [panel, setPanel] = useState<'topics' | 'show' | 'ask' | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [question, setQuestion] = useState('');
  const [broken, setBroken] = useState(1);
  const toggle = (next: typeof panel) => () => setPanel(now => (now === next ? null : next));
  return (
    <>
      <Picture asset={art.scenes?.sc_1} figure={art.sprites?.ch_a?.neutral} />
      <Sheet
        label="询问笔录"
        binding={<Stitches broken={broken} />}
        footer={panel === 'ask' ? <div className="px-5 pb-3"><Field label="自由提问" hideLabel value={question} onChange={setQuestion} placeholder="想问什么" maxLength={60} submitLabel="问" onSubmit={() => setQuestion('')} /></div> : (
          <Stubs>
            <Stub label="话题" active={panel === 'topics'} fresh onPress={toggle('topics')} />
            <Stub label="出示" active={panel === 'show'} onPress={toggle('show')} />
            <Stub label="拆穿" tone="zhu" onPress={() => setBroken(now => (now + 1) % 5)} />
            <Stub label="自由提问" onPress={toggle('ask')} />
          </Stubs>
        )}
      >
        <p className="printed hidden justify-between wide:flex"><span>询问笔录</span><span>第三页</span></p>
        <div className={cn('flex flex-wrap items-baseline gap-x-3.5 wide:mt-1', panel === 'show' && 'tall:hidden')}>
          <h1 className="text-title font-black tracking-[.03em]">{sample.person}</h1>
          <p className="text-small font-semibold text-ink-soft">{sample.role}</p>
        </div>
        <Rule className="mt-2" />
        <dl className="mt-3 hidden grid-cols-[30px_1fr] items-baseline gap-y-1 text-body text-ink-soft wide:grid">
          <dt className="printed">问</dt><dd>占位提问，只占一行。</dd>
          <dt className="printed">答</dt><dd>占位回答，长度大约两行，用来看清旧台词的样子。</dd>
          <dt className="printed">问</dt><dd>占位提问，仍是一行。</dd>
        </dl>
        <dl className="mt-2.5 grid grid-cols-[30px_1fr] items-baseline text-say font-semibold">
          <dt className="font-extrabold text-print-type">答</dt>
          <dd className="ruled">{sample.line}<span className="kept">{sample.kept}</span></dd>
        </dl>
        <div className="flex justify-between pt-1 pb-2">
          <TextButton label="全部记录" onPress={toggle('topics')} />
          <Stamp kind="recorded" animate />
        </div>
        {/* Upright, the tray lies across the page, between what was said and the stubs. */}
        {panel === 'show' && <div aria-hidden className="hidden h-[calc(var(--card-h)+44px)] tall:block" />}
      </Sheet>
      <Furniture at="interview" />
      {panel === 'show' && <div className="absolute inset-x-0 bottom-0 z-5 wide:left-(--rail-l) wide:right-[calc(var(--page-w)+2*var(--edge))] short:left-(--rail-l) short:right-[calc(var(--page-w)+var(--edge)+4px)] tall:bottom-[calc(var(--rail-b)+82px)]"><CardTray cards={CARDS} assets={art.evidence} selected={selected} onSelect={setSelected} filters used={['ev_02']} fresh={['ev_03']} /></div>}
      <Layer open={panel === 'topics'} onClose={() => setPanel(null)} title="话题">
        <div className="grid gap-2.5">
          {Array.from({ length: 12 }, (_, i) => <Option key={i} label={`占位问题 ${i + 1}：那天晚上听见了什么？`} fresh={i < 2} used={i > 7} onPress={() => setPanel(null)} />)}
        </div>
      </Layer>
    </>
  );
}
