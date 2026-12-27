'use client';

import { useState } from 'react';

import { BrassButton, KeyRow, Layer, Paper, ScrollFade, Slider, Speech, Switch, Tied } from '@/components/kit';
import { BRAND } from '@/lib/brand';
import { useCase } from '@/lib/client/case-store';
import { useFullscreen } from '@/lib/client/device';
import { useHapticsSupported } from '@/lib/client/haptics';
import { useInstall } from '@/lib/client/install';
import { useNav } from '@/lib/client/nav';
import { useSettings, type Settings as Choices } from '@/lib/client/settings';
import { forgetTold, useAnyTold } from '@/lib/client/tips';
import { useUpdate } from '@/lib/client/update';
import { cn } from '@/lib/utils';
import type { DialogueLine } from '@/types/case';

import { Group } from './Group';
import { ClassicRoom, DetectiveRoom } from './ThisRoom';
import './settings.css';

const SPEEDS: { value: Choices['textSpeed']; label: string }[] = [
  { value: 'slow', label: '慢' }, { value: 'normal', label: '中' }, { value: 'fast', label: '快' }, { value: 'instant', label: '整句' },
];
const SIZES: { value: Choices['fontScale']; label: string }[] = [
  { value: 0.9, label: '小' }, { value: 1, label: '中' }, { value: 1.15, label: '大' }, { value: 1.3, label: '特大' },
];
const SAMPLE: DialogueLine[] = [{ speaker: 'narrator', text: '台词就是这么大，这么快。' }];

const LAYER = 'settings';

interface SettingsProps {
  /** The code of a classic room. What means nothing to somebody who plays a suspect is left out there. */
  classic?: string;
}

/** 设置, on the home page and in every room: `openLayer('settings')` opens it. */
export function SettingsLayer(props: SettingsProps) {
  const { layers, closeLayer } = useNav();
  return <Layer title="设置" surface="brass" open={layers.includes(LAYER)} onClose={() => closeLayer(LAYER)}><Settings {...props} /></Layer>;
}

/** What the layer holds. */
export function Settings({ classic }: SettingsProps) {
  const { music, sfx, voice, textSpeed, fontScale, reduceMotion, showHotspots, tips, haptics, set } = useSettings();
  const vibrates = useHapticsSupported();
  const fullscreen = useFullscreen();
  const view = useCase();
  return (
    <div className="settings">
      <Group title="声音">
        <Slider label="音乐" value={music} onChange={value => set({ music: value })} />
        <Slider label="音效" value={sfx} onChange={value => set({ sfx: value })} />
        <Slider label="人声" value={voice} onChange={value => set({ voice: value })} />
      </Group>
      <Group title="文字">
        <KeyRow label="出字快慢" options={SPEEDS} value={textSpeed} onChange={value => set({ textSpeed: value })} />
        <KeyRow label="字号" options={SIZES} value={fontScale} onChange={value => set({ fontScale: value })} />
        <Sample manner={`${textSpeed} ${fontScale}`} />
      </Group>
      <Group title={classic ? '画面' : '画面和提醒'}>
        <Switch label="减少动态" note="东西直接到位，不滑不晃" on={reduceMotion} onChange={on => set({ reduceMotion: on })} />
        {!classic && <Switch label="可疑处常亮" note="勘查时一直标着能看的地方" on={showHotspots} onChange={on => set({ showHotspots: on })} />}
        {!classic && <Switch label="新手提醒" note="头一回遇到的事，助手说一句" on={tips} onChange={on => set({ tips: on })} />}
        {!classic && tips && <TellAgain />}
        {vibrates && <Switch label="震动" on={haptics} onChange={on => set({ haptics: on })} />}
        {fullscreen && <Switch label="全屏" on={fullscreen.active} onChange={fullscreen.toggle} />}
      </Group>
      <AppSettings />
      {view && <DetectiveRoom view={view} />}
      {classic && <ClassicRoom code={classic} />}
      <Group title="关于">
        <p><Tied text={`${BRAND.name}。${BRAND.origin}即兴的回答不算证词。`} /></p>
        <p>字体是 Noto Serif SC，按 <a href="/licenses/noto-serif-sc.txt" target="_blank" rel="noreferrer" className="-my-3 inline-block py-3 underline">SIL Open Font License 1.1</a> <Tied text="使用。" /></p>
      </Group>
    </div>
  );
}

/** Written with the pen, the size and the speed of a conversation, once more after every change and every tap. */
function Sample({ manner }: { manner: string }) {
  const [round, setRound] = useState(0);
  const [first] = useState(manner);
  // Words that are being written come into view by themselves, unless they are stuck to the page. When the settings are
  // opened, that would take the player past the first of them.
  const isUntouched = manner === first && round === 0;
  return (
    <Paper cut="strip" className={cn('settings-sample', isUntouched && 'sticky')}>
      <ScrollFade className="pr-2"><Speech key={`${manner} ${round}`} plain lines={SAMPLE} onDone={() => setRound(round + 1)} /></ScrollFade>
    </Paper>
  );
}

/** What this device has been told once is not repeated, unless the player wants it to be. */
function TellAgain() {
  const anyTold = useAnyTold();
  const [asked, setAsked] = useState(false);
  const tellAgain = () => {
    forgetTold();
    setAsked(true);
  };
  if (!anyTold && !asked) return null;
  return (
    <div className="settings-line">
      <p role="status">{anyTold ? '说过的提醒不再重复' : '下一局起，从头提醒一遍'}</p>
      {anyTold && <BrassButton label="重新看一遍" onPress={tellAgain} />}
    </div>
  );
}

/** Installing the game and changing to a new version, as long as there is something to do. */
function AppSettings() {
  const install = useInstall();
  const update = useUpdate();
  if (!install && !update) return null;
  return (
    <Group title="应用">
      {update && <div className="settings-line"><p>有新版本，换上不会丢进度</p><BrassButton label="换上" onPress={update} /></div>}
      {install?.kind === 'button' && <div className="settings-line"><p>装到桌面，打开就是全屏</p><BrassButton label="安装" onPress={install.install} /></div>}
      {install?.kind === 'guide' && <p><Tied text="想全屏玩：点浏览器的「分享」，再点「添加到主屏幕」。" /></p>}
    </Group>
  );
}
