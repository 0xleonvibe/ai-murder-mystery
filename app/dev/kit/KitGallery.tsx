'use client';

import { useEffect, useState } from 'react';

import { Stage } from '@/components/kit';
import { loadFont } from '@/lib/client/fonts';
import type { ImageAsset, ThemeKey } from '@/types/case';

import { CARDS, SAMPLES } from './samples';
import { Controls } from './views/Controls';
import { Confront } from './views/Confront';
import { Dossier } from './views/Dossier';
import { Evidence } from './views/Evidence';
import { Home } from './views/Home';
import { Interview } from './views/Interview';
import { Marks } from './views/Marks';

export interface Art {
  keyart?: ImageAsset;
  scenes?: Record<string, ImageAsset>;
  evidence?: Record<string, ImageAsset>;
  sprites?: Record<string, { neutral?: ImageAsset }>;
}

const VIEWS = { interview: Interview, evidence: Evidence, home: Home, confront: Confront, dossier: Dossier, controls: Controls, marks: Marks };
export type ViewName = keyof typeof VIEWS;

const THEMES: Record<ThemeKey, string> = { tutorial: '稿纸', storm: '信笺', tang: '黄麻', shanghai: '表格' };
const NAMES: Record<ViewName, string> = { interview: '问话', evidence: '证物', home: '首页', confront: '拆穿', dossier: '卷宗', controls: '控件', marks: '印章与线' };
const FRAMES = [[1180, 820], [820, 1180], [412, 915], [915, 412]] as const;

interface KitGalleryProps {
  art: Art;
  /** One view at the size of the window. Without it: all layouts on one long page. */
  view?: ViewName;
  theme?: ThemeKey;
  long: boolean;
}

export function KitGallery({ art, view, theme: initial = 'storm', long }: KitGalleryProps) {
  const [theme, setTheme] = useState(initial);
  const [shown, setShown] = useState<ViewName>('interview');
  const sample = long ? SAMPLES.long : SAMPLES.short;

  useEffect(() => { void loadFont(JSON.stringify([SAMPLES, CARDS, THEMES, NAMES])); }, []);

  if (view) {
    const View = VIEWS[view];
    return <Stage theme={theme}><View art={art} sample={sample} /></Stage>;
  }
  const View = VIEWS[shown];
  return (
    <main className="h-dvh overflow-auto bg-[#26211d] p-6 text-core">
      <h1 className="text-title font-black">组件陈列</h1>
      <div className="my-4 flex flex-wrap gap-3">
        <Choice options={NAMES} value={shown} onChange={setShown} />
        <Choice options={THEMES} value={theme} onChange={setTheme} />
      </div>
      <div className="flex w-max flex-wrap gap-8">
        {FRAMES.map(([width, height]) => (
          <figure key={width}>
            <figcaption className="pb-2">{width} × {height}</figcaption>
            {/* the transform makes this box, not the window, the one a Stage fills */}
            <div className="relative translate-z-0 overflow-hidden" style={{ width, height }}>
              <Stage key={theme} theme={theme}><View art={art} sample={sample} /></Stage>
            </div>
          </figure>
        ))}
      </div>
    </main>
  );
}

function Choice<K extends string>({ options, value, onChange }: { options: Record<K, string>; value: K; onChange: (value: K) => void }) {
  return (
    <span className="flex overflow-hidden border border-brass">
      {(Object.keys(options) as K[]).map(key => (
        <button key={key} type="button" aria-pressed={key === value} className="min-h-11 px-4 aria-pressed:bg-brass aria-pressed:text-ink" onClick={() => onChange(key)}>{options[key]}</button>
      ))}
    </span>
  );
}
