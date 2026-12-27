'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { feedback } from './feedback';
import { Icon } from './Icon';
import { Scale, Studs } from './Gauges';

type PlateProps = {
  onSettings: () => void;
  /** Something is wrong, for example 「断线，正在重连」. Takes the place of the progress, or of `children`. */
  status?: string;
  /** No longer than what is on it. */
  fit?: boolean;
  className?: string;
} & ({
  /** 0–5 */
  credibility: number;
  /** 0–1, how close the investigation is to its next step. */
  progress: number;
  /** Set = that step can be taken. The gauge catches the light, and a tap on it leads there. */
  onProgress?: () => void;
  children?: undefined;
} | {
  credibility?: undefined;
  progress?: undefined;
  onProgress?: undefined;
  /** Engraved on it instead, where there is nothing to be measured. */
  children?: ReactNode;
});

/** The standing plate: credibility, progress and settings. */
export function Plate({ credibility, progress, onProgress, children, status, fit, onSettings, className }: PlateProps) {
  const trouble = status !== undefined && <span role="status" className="plate-status"><i />{status}</span>;
  return (
    <div className={cn('plate brass', className)} data-fit={fit || undefined}>
      {credibility === undefined ? trouble || children : <><Credibility value={credibility} />{trouble || <Progress at={progress} onPress={onProgress} />}</>}
      <button type="button" aria-label="设置" className="knob" onClick={() => { feedback('tap'); onSettings(); }}><Icon name="settings" /></button>
    </div>
  );
}

/** A way out of the screen, cut into the left end of the plate. */
export function PlateKey({ label, onPress, className }: { label: string; onPress: () => void; className?: string }) {
  return (
    <button type="button" className={cn('plate-key', className)} onClick={() => { feedback('back'); onPress(); }}>
      <Icon name="back" className="size-5.5" />
      <span>{label}</span>
    </button>
  );
}

const FULL = 5;

/** A change is heard as well as seen. */
function Credibility({ value }: { value: number }) {
  const known = useRef(value);
  useEffect(() => {
    const change = value - known.current;
    known.current = value;
    if (change > 0) feedback('lamp', 'success');
    if (change < 0) feedback('miss', 'warning');
  }, [value]);
  return <><span>信誉</span><Studs lit={value} of={FULL} label={`信誉 ${value}，满分 ${FULL}`} /></>;
}

function Progress({ at, onPress }: { at: number; onPress?: () => void }) {
  const gauge = <span className="plate-progress"><Scale at={at} label={`调查进度百分之 ${Math.round(at * 100)}`} /><span aria-hidden>进度</span></span>;
  if (!onPress) return gauge;
  return <button type="button" className="plate-way" onClick={() => { feedback('tap'); onPress(); }}>{gauge}<span className="sr-only">，可以往下走了</span></button>;
}
