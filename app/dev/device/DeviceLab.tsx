'use client';

import { useEffect, useState, type ReactNode } from 'react';

import { audio, themeMusic, type SfxName } from '@/lib/client/audio';
import { enterFullscreen, isInstalled, isIpad, useFullscreen } from '@/lib/client/device';
import { useFontReady } from '@/lib/client/fonts';
import { haptic, useHapticsSupported, type HapticKind } from '@/lib/client/haptics';
import { useInstall } from '@/lib/client/install';
import { useSettings, type Settings } from '@/lib/client/settings';
import { useUpdate } from '@/lib/client/update';
import { useKeyboardInset } from '@/lib/client/use-keyboard-inset';
import { usePress } from '@/lib/client/use-press';
import { useWakeLock } from '@/lib/client/use-wake-lock';
import type { AmbienceKey, AudioAsset, MusicCue, ThemeKey } from '@/types/case';

import { audioSpy } from './audio-spy';

const THEMES: ThemeKey[] = ['tutorial', 'storm', 'tang', 'shanghai'];
const CUES: MusicCue[] = ['title', 'explore', 'interview', 'tension', 'deduce', 'showdown', 'truth'];
const AMBIENCES: AmbienceKey[] = [
  'blizzard', 'fireplace', 'wind_attic', 'machine_room', 'rain_street', 'city_night', 'dance_hall', 'quiet_room',
  'night_insects', 'temple', 'market', 'river', 'train', 'garden_day',
];
const EFFECTS: SfxName[] = [
  'tap', 'confirm', 'back', 'page', 'open', 'close', 'type', 'discover', 'evidence', 'examine', 'locked', 'unlock',
  'record', 'present', 'break', 'miss', 'lamp', 'link', 'solve', 'stamp', 'round', 'stage', 'win', 'fail',
];
const HAPTICS: HapticKind[] = ['tap', 'success', 'warning', 'heavy'];

// For scripts/e2e/device.mjs and for the console of a tablet that is plugged in.
if (typeof window !== 'undefined') Object.assign(window, { deviceLab: { audio, themeMusic, spy: audioSpy } });

/** One second of 440 Hz as a WAV file, looped twice a second. Any flaw in looping is heard as a click. */
function testTone(): AudioAsset {
  const rate = 48000;
  const bytes = rate * 2;
  const wav = new DataView(new ArrayBuffer(44 + bytes));
  const write = (at: number, text: string) => [...text].forEach((char, i) => wav.setUint8(at + i, char.charCodeAt(0)));
  write(0, 'RIFF');
  wav.setUint32(4, 36 + bytes, true);
  write(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true); // length of this block
  wav.setUint16(20, 1, true); // PCM
  wav.setUint16(22, 1, true); // channels
  wav.setUint32(24, rate, true);
  wav.setUint32(28, bytes, true); // per second
  wav.setUint16(32, 2, true); // bytes per frame
  wav.setUint16(34, 16, true); // bits per sample
  write(36, 'data');
  wav.setUint32(40, bytes, true);
  for (let i = 0; i < rate; i += 1) wav.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 440 * i) / rate) * 8000, true);
  return { src: URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })), seconds: 0.5, loop: [0.25, 0.75] };
}

function readFacts() {
  const style = getComputedStyle(document.documentElement);
  const probe = getComputedStyle(document.getElementById('safe-area-probe')!);
  return {
    安全上下文: isSecureContext,
    从主屏幕打开: isInstalled(),
    iPad: isIpad(),
    窗口: `${innerWidth}×${innerHeight}`,
    屏幕: `${screen.width}×${screen.height}`,
    可视区: visualViewport ? `${Math.round(visualViewport.width)}×${Math.round(visualViewport.height)} +${Math.round(visualViewport.offsetTop)}` : '无',
    安全区: probe.padding,
    变量: Object.fromEntries(['--fs', '--kb', '--wc-top', '--wc-left'].map(name => [name, style.getPropertyValue(name)])),
    缓存服务: 'serviceWorker' in navigator ? (navigator.serviceWorker.controller ? '在用' : '未接管') : '不支持',
    浏览器: navigator.userAgent,
  };
}

function readAudio() {
  return {
    响度: audioSpy.level().toFixed(3),
    上下文: audioSpy.contexts().map(context => `${context.state} ${context.currentTime.toFixed(1)}s @${context.sampleRate}`),
    正在播放: [...audioSpy.sounding.values()].map(source => (
      `${source.length.toFixed(1)}s ${source.loop ? '循环' : '一次'} 从 ${source.from.toFixed(1)}s${source.silentAt ? ' 淡出中' : ''}`
    )),
  };
}

/** What is going on right now, four times a second. Of fixed height, so that nothing below it moves under a finger. */
function Live({ id, read }: { id: string; read: () => unknown }) {
  const [text, setText] = useState('');
  useEffect(() => {
    const timer = setInterval(() => setText(JSON.stringify(read(), null, 1)), 250);
    return () => clearInterval(timer);
  }, [read]);
  return <pre id={id} className="h-60 basis-full overflow-auto whitespace-pre-wrap break-all border border-white/20 p-2 text-xs">{text}</pre>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-white/20 py-4">
      <h2 className="mb-2 font-bold">{title}</h2>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </section>
  );
}

function Button({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="min-h-11 min-w-11 border border-white/40 px-3">{children}</button>;
}

function AudioSection() {
  const [theme, setTheme] = useState<ThemeKey>('storm');
  return (
    <Section title="声音">
      <Live id="audio" read={readAudio} />
      {THEMES.map(key => <Button key={key} onClick={() => setTheme(key)}>{key === theme ? `● ${key}` : key}</Button>)}
      <span className="basis-full" />
      {CUES.map(cue => <Button key={cue} onClick={() => audio.music(themeMusic(theme), cue)}>{cue}</Button>)}
      <Button onClick={() => audio.music({ explore: testTone() }, 'explore')}>循环测试音</Button>
      <Button onClick={() => audio.music(null, null)}>停止音乐</Button>
      <span className="basis-full" />
      {AMBIENCES.map(key => <Button key={key} onClick={() => audio.ambience(key)}>{key}</Button>)}
      <Button onClick={() => audio.ambience(null)}>停止环境声</Button>
      <span className="basis-full" />
      {EFFECTS.map(name => <Button key={name} onClick={() => audio.play(name)}>{name}</Button>)}
    </Section>
  );
}

function SettingsSection() {
  const { set, ...settings } = useSettings();
  const toggles = ['reduceMotion', 'showHotspots', 'tips', 'haptics'] as const;
  return (
    <Section title="设置">
      <pre id="settings" className="basis-full whitespace-pre-wrap break-all text-xs">{JSON.stringify(settings)}</pre>
      {(['music', 'sfx'] as const).map(key => (
        <label key={key}>
          {key} <input type="range" min={0} max={1} step={0.05} value={settings[key]} onChange={event => set({ [key]: Number(event.target.value) })} />
        </label>
      ))}
      {([0.9, 1, 1.15, 1.3] as Settings['fontScale'][]).map(scale => <Button key={scale} onClick={() => set({ fontScale: scale })}>字号 {scale}</Button>)}
      {(['slow', 'normal', 'fast', 'instant'] as Settings['textSpeed'][]).map(speed => <Button key={speed} onClick={() => set({ textSpeed: speed })}>{speed}</Button>)}
      {toggles.map(key => <Button key={key} onClick={() => set({ [key]: !settings[key] })}>{key}: {String(settings[key])}</Button>)}
      <p className="basis-full" style={{ fontSize: 'calc(1rem * var(--fs))' }}>这行字跟着字号变。</p>
    </Section>
  );
}

function PressSection() {
  const [counts, setCounts] = useState({ tap: 0, innerTap: 0, holdStart: 0, holdEnd: 0, turnedTap: 0 });
  const [turned, setTurned] = useState(false);
  const count = (key: keyof typeof counts) => () => setCounts(now => ({ ...now, [key]: now[key] + 1 }));
  const outer = usePress({ onTap: count('tap'), onHoldStart: count('holdStart'), onHoldEnd: count('holdEnd') });
  const inner = usePress({ onTap: count('innerTap') });
  const holding = counts.holdStart > counts.holdEnd;
  return (
    <Section title="点按与长按">
      <pre id="press" className="basis-full text-xs">{JSON.stringify(counts)}</pre>
      <div
        id="press-area"
        role="button"
        tabIndex={0}
        aria-label="按压区"
        className="grid h-40 w-full place-content-center border border-white/40"
        style={{ background: holding ? '#6b4f25' : undefined }}
        {...outer}
      >
        <button id="press-inner" type="button" className="min-h-14 border border-white/40 px-6" {...inner}>里面的按钮</button>
      </div>
      <div id="press-turning" className="grid h-14 w-full border border-white/40">
        {turned
          ? <button type="button" onClick={() => { count('turnedTap')(); setTurned(false); }}>下一页的按钮</button>
          : <TurningButton onTurn={() => setTurned(true)} />}
      </div>
      <div id="press-scroller" className="h-32 w-full overflow-auto border border-white/40">
        <div className="w-[200%]" {...outer}>
          可以拖动的图，长按也不会被拎起来
          {/* eslint-disable-next-line @next/next/no-img-element -- a plain picture is what this is about */}
          <img src="/icons/icon-512.png" alt="" />
        </div>
      </div>
    </Section>
  );
}

/** Gone before the finger is. */
function TurningButton({ onTurn }: { onTurn: () => void }) {
  return <button type="button" {...usePress({ onHoldStart: onTurn })}>长按翻页</button>;
}

function ScreenSection() {
  const [awake, setAwake] = useState(false);
  const fullscreen = useFullscreen();
  const install = useInstall();
  const update = useUpdate();
  const vibrates = useHapticsSupported();
  useWakeLock(awake);
  return (
    <Section title="屏幕、安装、更新">
      <Button onClick={() => setAwake(!awake)}>{awake ? '屏幕常亮：开' : '屏幕常亮：关'}</Button>
      {vibrates ? HAPTICS.map(kind => <Button key={kind} onClick={() => haptic(kind)}>震动 {kind}</Button>) : <span>不支持震动</span>}
      <Button onClick={enterFullscreen}>点灯（安卓同时全屏）</Button>
      {fullscreen ? <Button onClick={fullscreen.toggle}>{fullscreen.active ? '退出全屏' : '全屏'}</Button> : <span>不提供全屏</span>}
      {!install && <span>不提供安装</span>}
      {install?.kind === 'button' && <Button onClick={install.install}>安装</Button>}
      {install?.kind === 'guide' && <Button onClick={install.markSeen}>分享 → 添加到主屏幕{install.hintSeen ? '（看过）' : ''}</Button>}
      {update ? <Button onClick={update}>有新版本，点这里更新</Button> : <span>已是最新</span>}
    </Section>
  );
}

function FontSection() {
  const text = '提灯问案：以上所述，句句属实。';
  const ready = useFontReady(text);
  return (
    <Section title="字体">
      <p id="font-sample" data-ready={ready} className="text-3xl font-black transition-opacity" style={{ opacity: ready ? 1 : 0 }}>{text}</p>
    </Section>
  );
}

function KeyboardBar() {
  const inset = useKeyboardInset();
  return (
    <label className="fixed inset-x-0 bottom-0 flex items-center gap-2 bg-stone-900 p-2" style={{ paddingBottom: 'max(8px, var(--safe-b))', transform: 'translateY(calc(-1 * var(--kb)))' }}>
      <input id="keyboard-field" className="min-h-11 flex-1 border border-white/40 px-2" placeholder="点这里，输入条应贴着键盘" />
      <output id="keyboard-inset">{inset}</output>
    </label>
  );
}

/** Every device feature on one plain page: for the end-to-end test and for trying out a real tablet. */
export function DeviceLab() {
  return (
    <main className="mx-auto max-w-3xl p-4 pb-32">
      <h1 className="text-xl font-bold">设备试验页</h1>
      <div id="safe-area-probe" hidden style={{ padding: 'var(--safe-t) var(--safe-r) var(--safe-b) var(--safe-l)' }} />
      <Live id="facts" read={readFacts} />
      <AudioSection />
      <PressSection />
      <ScreenSection />
      <SettingsSection />
      <FontSection />
      <KeyboardBar />
    </main>
  );
}
