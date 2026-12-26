'use client';

import { AnimatePresence } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import {
  Art, CinemaFrame, Lamp, Rule, ScenePan, Sheet, Speech, Sprite, Stage, Stitches, Tear, useStage,
  type CinemaBeat, type LampLevel, type SpeechHandle, type SpriteSet,
} from '@/components/kit';
import { loadFont } from '@/lib/client/fonts';
import { useSettings } from '@/lib/client/settings';
import type { Emotion, ImageAsset, ThemeKey } from '@/types/case';

import { BEATS, CARDS, LINES, SPOTS, STATEMENTS, TITLE } from './samples';

const THEMES: ThemeKey[] = ['storm', 'tang', 'shanghai', 'tutorial'];
const SPEEDS = [1, 0.5, 0.2, 0.1];
const CROPS = ['half', 'face', 'full'] as const;
const EMOTIONS: Emotion[] = ['neutral', 'guarded', 'smile', 'angry', 'shock', 'sorrow', 'broken'];

interface Pictures {
  /** A place, and others to change to. */
  scenes: ImageAsset[];
  /** `undefined`: nobody has painted them yet. */
  people: (SpriteSet | undefined)[];
  evidence: ImageAsset;
}

const ACTS: Record<string, { name: string; Act: (pictures: Pictures) => ReactNode }> = {
  interview: { name: '问话', Act: Interview },
  tear: { name: '拆穿', Act: Broken },
  scene: { name: '勘查', Act: Scene },
  lineup: { name: '列队', Act: LineUp },
  art: { name: '画', Act: Paintings },
  lamp: { name: '灯', Act: Lamps },
  cinema: { name: '过场', Act: Cinema },
};

const cycle = <T,>(list: readonly T[], now: T) => list[(list.indexOf(now) + 1) % list.length];

/**
 * Every performance on its own, as slow as needed: /dev/stage?act=tear&theme=tang&speed=0.2&bare.
 * What an act can go through starts with `&person=1`, `&card=2`, `&say=3`, `&scene=1` or `&crop=1`.
 */
export function StageLab(pictures: Pictures) {
  const query = useSearchParams();
  const [act, setAct] = useState(query.get('act') ?? 'interview');
  const [theme, setTheme] = useState((query.get('theme') ?? 'storm') as ThemeKey);
  const [speed, setSpeed] = useState(Number(query.get('speed') ?? 1));
  const [take, setTake] = useState(0);
  const { reduceMotion, set } = useSettings();
  const { Act } = ACTS[act] ?? ACTS.interview;
  useSlowMotion(speed);
  useEffect(() => { void loadFont(JSON.stringify([CARDS, STATEMENTS, LINES, BEATS])); }, []);

  return (
    <Stage theme={theme}>
      <Act key={`${act} ${take}`} {...pictures} />
      {!query.has('bare') && (
        <nav aria-label="陈列" className="absolute top-1 left-1 z-40 flex max-w-[calc(100%-8px)] flex-wrap gap-1 text-sm text-core">
          {Object.entries(ACTS).map(([key, { name }]) => (
            <Knob key={key} on={key === act} onPress={() => { setAct(key); setTake(take + 1); }}>{name}</Knob>
          ))}
          <Knob onPress={() => setTheme(cycle(THEMES, theme))}>{theme}</Knob>
          <Knob onPress={() => setSpeed(cycle(SPEEDS, speed))}>{speed}×</Knob>
          <Knob on={reduceMotion} onPress={() => set({ reduceMotion: !reduceMotion })}>少动</Knob>
        </nav>
      )}
    </Stage>
  );
}

/** One of a list, first the one in the address: `&card=2`. Returns it, the way to the next one, and its number. */
function useChoice<T>(key: string, list: readonly T[]) {
  const query = useSearchParams();
  const [at, setAt] = useState(Number(query.get(key) ?? 0));
  return [list[at], () => setAt((at + 1) % list.length), at] as const;
}

function Knob({ on, onPress, children }: { on?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPress} className="h-11 min-w-11 bg-black/70 px-2 aria-pressed:bg-zhu">{children}</button>
  );
}

/** Applies to animations as they start: everything on this page runs on CSS, `animate()` or motion's own use of it. */
function useSlowMotion(speed: number): void {
  useEffect(() => {
    let frame = requestAnimationFrame(function slow() {
      for (const animation of document.getAnimations()) if (animation.playbackRate !== speed) animation.playbackRate = speed;
      frame = requestAnimationFrame(slow);
    });
    return () => cancelAnimationFrame(frame);
  }, [speed]);
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="absolute bottom-2 left-24 z-30 flex flex-wrap gap-1 text-sm text-core tall:bottom-1 tall:left-1">{children}</div>;
}

function Interview({ scenes, people }: Pictures) {
  const [sprites, nextPerson, person] = useChoice('person', people);
  const [emotion, setEmotion] = useState<Emotion>('neutral');
  const [run, setRun] = useState(0);
  const speech = useRef<SpeechHandle>(null);
  return (
    <>
      <Art asset={scenes[0]} blur dim={0.15} />
      <div className="absolute inset-0" onClick={() => speech.current?.next()}>
        <Sprite key={person} sprites={sprites} emotion={emotion} speaking={run >= 0} align="aside" />
      </div>
      <AnimatePresence>
        <Sheet key="sheet" label="笔录" binding={<Stitches broken={1} />}>
          <h2 className="text-title font-black">某人</h2>
          <Rule className="mt-2 mb-3" />
          {run >= 0 && (
            <Speech key={run} ref={speech} lines={LINES} onLine={line => { if (line.emotion) setEmotion(line.emotion); }} onDone={() => setRun(-1)} />
          )}
        </Sheet>
      </AnimatePresence>
      {run < 0 && <Panel><Knob onPress={() => setRun(take => take + 2)}>再说一遍</Knob><Knob onPress={nextPerson}>换人</Knob></Panel>}
    </>
  );
}

function Broken({ scenes, people, evidence }: Pictures) {
  const [run, setRun] = useState(0);
  const [statement, nextStatement] = useChoice('say', STATEMENTS);
  const [card, nextCard] = useChoice('card', CARDS);
  const [sprites, nextPerson, person] = useChoice('person', people);
  return (
    <>
      <Art asset={scenes[0]} blur dim={0.15} />
      <Sprite key={person} sprites={sprites} emotion="shock" />
      <Panel>
        <Knob onPress={() => setRun(run + 1)}>拆穿</Knob>
        <Knob onPress={nextStatement}>{statement.length} 字</Knob>
        <Knob onPress={nextCard}>{card.kind}</Knob>
        <Knob onPress={nextPerson}>换人</Knob>
      </Panel>
      {run % 2 === 0 && (
        <Tear
          statement={statement}
          card={card}
          asset={evidence}
          sprite={sprites?.shock}
          backdrop={scenes[0]}
          breaks={2}
          credibility={{ from: 4, to: 5 }}
          onDone={() => setRun(run + 1)}
        />
      )}
    </>
  );
}

function Scene({ scenes }: Pictures) {
  const [lit, setLit] = useState(false);
  const [note, setNote] = useState('');
  return (
    <>
      <ScenePan
        asset={scenes[0]}
        autoPan
        onLight={setLit}
        onMiss={(at, { width }) => setNote(`点空 ${at.x.toFixed(1)}%，${at.y.toFixed(1)}%（画宽 ${Math.round(width)}）`)}
      >
        {SPOTS.map(([name, x, y]) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            onClick={() => setNote(`点到${name}`)}
            className="absolute size-14 -translate-1/2 rounded-full border-2 border-dashed border-brass-hi transition-opacity"
            style={{ left: `${x}%`, top: `${y}%`, opacity: lit ? 0.95 : 0.25 }}
          />
        ))}
      </ScenePan>
      {note && <p role="status" className="absolute right-2 bottom-2 bg-black/70 px-3 py-2 text-core">{note}</p>}
    </>
  );
}

function LineUp({ scenes, people }: Pictures) {
  const { layout } = useStage();
  const [lit, setLit] = useState(1);
  const columns = layout === 'tall' ? 2 : 5;
  return (
    <>
      <Art asset={scenes[0]} blur dim={0.45} />
      <div className="absolute inset-x-0 top-14 bottom-0 grid" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
        {people.map((sprites, i) => (
          <button key={i} type="button" aria-label={`第${i + 1}人`} className="relative" onClick={() => setLit(i)}>
            <Sprite sprites={sprites} crop={layout === 'tall' ? 'half' : 'full'} dim={i === lit ? 0 : 0.62} small />
          </button>
        ))}
      </div>
    </>
  );
}

function Paintings({ scenes, people }: Pictures) {
  const [asset, nextAsset] = useChoice('scene', scenes);
  const [blur, setBlur] = useState(false);
  const [dim, setDim] = useState(0);
  const [sprites, nextPerson, person] = useChoice('person', people);
  const [emotion, setEmotion] = useState<Emotion>('neutral');
  const [crop, nextCrop] = useChoice('crop', CROPS);
  const [speaking, setSpeaking] = useState(false);
  return (
    <>
      <Art asset={asset} blur={blur} dim={dim} />
      <Sprite key={person} sprites={sprites} emotion={emotion} crop={crop} speaking={speaking} dim={dim} />
      <Panel>
        <Knob onPress={nextAsset}>换画</Knob>
        <Knob on={blur} onPress={() => setBlur(!blur)}>虚化</Knob>
        <Knob on={dim > 0} onPress={() => setDim(dim ? 0 : 0.6)}>压暗</Knob>
        <Knob onPress={nextPerson}>换人</Knob>
        <Knob onPress={nextCrop}>{crop}</Knob>
        <Knob on={speaking} onPress={() => setSpeaking(!speaking)}>说话</Knob>
        {EMOTIONS.map(name => <Knob key={name} on={name === emotion} onPress={() => setEmotion(name)}>{name}</Knob>)}
      </Panel>
    </>
  );
}

function Lamps() {
  const [level, setLevel] = useState<LampLevel>(3);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="absolute inset-0 flex items-end justify-center gap-[6cqw] pb-24">
        <Lamp level={level} busy={busy} size="min(56dvh, 88vw)" />
        <Lamp level={level} busy={busy} size={120} />
        <Lamp level={level} busy={busy} size={44} />
      </div>
      <Panel>
        {([0, 1, 2, 3] as const).map(step => <Knob key={step} on={step === level} onPress={() => setLevel(step)}>{step} 档</Knob>)}
        <Knob on={busy} onPress={() => setBusy(!busy)}>等待</Knob>
      </Panel>
    </>
  );
}

function Cinema({ scenes, people }: Pictures) {
  const [run, setRun] = useState(0);
  if (run < 0) return <Panel><Knob onPress={() => setRun(1)}>再放一遍</Knob></Panel>;
  const beats = BEATS.map(({ scene, person, ...beat }): CinemaBeat => ({
    ...beat,
    picture: typeof scene === 'number' ? scenes[scene] : scene,
    figure: person === undefined ? undefined : { sprites: people[person] },
  }));
  return <CinemaFrame key={run} title={TITLE} beats={beats} onDone={() => setRun(-1)} />;
}
