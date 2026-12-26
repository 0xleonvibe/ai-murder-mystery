import { useState } from 'react';

import { BrassButton, CardFace, CardTray, Field, Icon, InkButton, Layer, LockWheels, Option, Paper, Plate, PlateKey, Scale, ScrollFade, SheetHead, Stub, Stubs, Studs, TextButton, Ticker, Toast, Volume, Wheels, type IconName } from '@/components/kit';

import { CARDS } from '../samples';
import type { ViewProps } from './parts';
import { Settings } from './Settings';

const ICONS: IconName[] = ['settings', 'lamp', 'lens', 'pencil', 'seal', 'back', 'next', 'lock', 'close', 'check', 'share'];

/** Every control in every state. */
export function Controls({ art, sample }: ViewProps) {
  const [text, setText] = useState('');
  const [code, setCode] = useState('');
  const [layer, setLayer] = useState<'paper' | 'brass' | null>(null);
  const [showing, setShowing] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);
  const [news, setNews] = useState<{ id: string; text: string } | null>(null);
  const [on, setOn] = useState(true);
  const [signed, setSigned] = useState(false);
  const [motive, setMotive] = useState(1);
  const nothing = () => undefined;
  return (
    <ScrollFade className="absolute inset-0 bg-[#2a241f] p-5">
      <div className="mx-auto grid max-w-[1100px] items-start gap-6 wide:grid-cols-2">
        <Paper stock="form" className="grid gap-3 p-6">
          <SheetHead level={2} title={sample.person} note={sample.role} className="m-0"><TextButton label="全部记录" onPress={() => setLayer('paper')} /></SheetHead>
          <p className="ruled text-say font-semibold">{sample.line}<span className="kept">{sample.kept}</span></p>
          <Field label="落款" value={text} onChange={setText} placeholder="你的称呼" maxLength={12} />
          <Field label="自由提问" hideLabel value={text} onChange={setText} placeholder="想问什么" submitLabel="问" onSubmit={() => setText('')} />
          <SheetHead level={2} size="head" title={sample.place} note={sample.found} className="m-0"><Icon name="lens" /></SheetHead>
          <p className="text-hero">{sample.person}</p><p className="text-title">{sample.person}</p><p className="text-head">{sample.person}</p><p className="text-sub">{sample.person}</p>
          <Stubs dim><Stub label="话题" onPress={nothing} /><Stub label="拆穿" tone="zhu" onPress={nothing} /><Stub label="自由提问" onPress={nothing} /></Stubs>
        </Paper>
        <Paper className="p-3">
          <Stubs><Stub label="话题" fresh onPress={nothing} /><Stub label="出示" active onPress={nothing} /><Stub label="拆穿" tone="zhu" onPress={nothing} /><Stub label="自由提问" onPress={nothing} /></Stubs>
          <Stubs className="mt-6"><Stub label="侦探" note="你来查案" onPress={nothing} /><Stub label="拆穿" tone="zhu" disabledReason="信誉已经见底，先去找一件新证物" onPress={nothing} /><Stub label="自由提问" disabledReason="他不太想闲聊，挑个话题问吧" onPress={nothing} /></Stubs>
          <div className="mt-5 grid gap-3 px-2 pb-2">
            <InkButton label="当面对质" onPress={nothing} />
            <InkButton label={signed ? '已经落印' : '按住落印'} note="以上所述，句句属实" hold onPress={() => setSigned(true)} />
            <InkButton label="按得久一些" hold={{ ms: 1250 }} sound="stamp" onPress={nothing} />
            <InkButton label="写结案呈文" disabledReason="还有两处疑问没有解开" onPress={nothing} />
          </div>
        </Paper>
        <div className="brass flex flex-wrap items-center gap-4 p-5">
          <BrassButton label="跳过" icon="next" onPress={nothing} /><BrassButton label="自动" active={on} onPress={() => setOn(!on)} /><BrassButton icon="settings" aria-label="设置" onPress={() => setLayer('brass')} /><BrassButton icon="back" aria-label="返回" onPress={nothing} /><BrassButton label="出示" onPress={() => setShowing(true)} /><BrassButton label="动静" onPress={() => setNews({ id: String(Date.now()), text: '沈砚、林晚又找到三样东西' })} /><BrassButton label="跟上" onPress={() => setNews({ id: 'on', text: '沈砚带大家进入第一幕' })} />
          <span className="flex flex-wrap gap-3">{ICONS.map(name => <Icon key={name} name={name} />)}</span>
        </div>
        <div className="brass p-5"><Settings /></div>
        <Paper className="grid content-start gap-2.5 p-5">
          {['占位说法，一行就够', '占位说法，写得长一些，看看选项到了第二行怎样对齐', '占位说法三'].map((label, i) => <Option key={label} label={label} chosen={motive === i} onPress={() => setMotive(i)} />)}
          <Option label="占位说法四" note="灯是十点以后才灭的，他不可能在场。" chosen={false} struck onPress={nothing} />
          <Option label="占位问题：那天晚上听见了什么？" fresh onPress={nothing} />
          <Option label="占位问题：你和他认识多久了？" used onPress={nothing} />
          {['占位手法，编了号', '占位手法，写得长一些，看看编号和第二行怎样对齐'].map((label, i) => <Option key={label} mark={'甲乙'[i]} label={label} chosen={motive === i} onPress={() => setMotive(i)} />)}
        </Paper>
        <LockWheels value={code} onChange={setCode} onSubmit={nothing} />
        <div className="grid gap-4">
          <div className="relative h-16"><Plate fit onSettings={nothing}><PlateKey label="回去再查" onPress={nothing} /></Plate></div>
          <div className="brass flex flex-wrap items-center gap-6 p-4"><Studs lit={2} of={4} label="2 处" /><Studs lit={3} of={4} label="3 处" className="[--stud:20px]" /><Scale at={0.4} /><Wheels code={code || 'KQ7M2'} className="min-w-60 [--letter:28px] [--wheel:56px]" /></div>
        </div>
        <div className="grid grid-cols-2 gap-6">{CARDS.slice(0, 4).map(card => <CardFace key={card.id} card={card} asset={art.evidence?.[card.id]} size="full" dim={card.id === CARDS[1].id} />)}</div>
        <div className="relative h-96"><Volume theme="tang" title="占位案" art={art.keyart} rank="S" turn="right" /></div>
      </div>
      <Layer open={layer !== null} onClose={() => setLayer(null)} title={layer === 'brass' ? '设置' : '全部记录'} surface={layer ?? 'paper'} footer={layer === 'paper' && <InkButton label="誊抄一份" onPress={() => setNotice({ id: String(Date.now()), text: '笔墨不在手边，过一会儿再试' })} />}>
        {layer === 'brass' ? <Settings /> : Array.from({ length: 24 }, (_, i) => <p key={i} className="py-2 text-body font-semibold">占位记录第 {i + 1} 行，用来看滚动和边缘淡出。</p>)}
      </Layer>
      <Layer
        open={showing}
        onClose={() => setShowing(false)}
        title="拿哪一张出来？"
        footerBeside
        footer={<><CardTray cards={CARDS} assets={art.evidence} selected={picked} onSelect={setPicked} /><div className="px-4 pt-3 pb-2"><InkButton label="放到桌上" note="所有人都会看见，收不回来" disabledReason={picked.length ? undefined : '先抽一张出来'} onPress={() => setShowing(false)} /></div></>}
      >
        <p className="text-body font-semibold">{CARDS.find(({ id }) => id === picked[0])?.title ?? '抽一张看看，想好了再放到桌上。'}</p>
      </Layer>
      <Toast notice={notice} onDone={() => setNotice(null)} />
      <Ticker news={news} action={news?.id === 'on' ? { label: '跟上', onPress: () => setNews(null) } : undefined} onDone={() => setNews(null)} />
    </ScrollFade>
  );
}
