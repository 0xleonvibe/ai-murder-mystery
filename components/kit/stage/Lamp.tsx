'use client';

import { useState } from 'react';

import { cn } from '@/lib/utils';

import './Lamp.css';

export type LampLevel = 0 | 1 | 2 | 3;

interface LampProps {
  /** 0 is out, 3 is full light. */
  level?: LampLevel;
  /** Height of the lamp, px or any CSS length. */
  size?: number | string;
  /** The wick hops: an answer is on its way. */
  busy?: boolean;
  /** A thing in the picture and not a sign next to words. The silk lamp has no foot to stand on, so it hangs on a long cord. */
  scenic?: boolean;
  /** What the lamp stands for, when nothing next to it says so. */
  label?: string;
  className?: string;
}

/** The lamp of the case. It flares up when it is lit, sinks when it loses light, and smokes when it goes out. */
export function Lamp({ level = 3, size = 160, busy, scenic, label, className }: LampProps) {
  const [now, setNow] = useState({ level, change: undefined as 'up' | 'down' | undefined, count: 0 });
  if (level !== now.level) setNow({ level, change: level > now.level ? 'up' : 'down', count: now.count + 1 });
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('lamp', className)}
      style={{ height: size }}
      data-level={level}
      data-change={now.change}
      data-busy={busy || undefined}
      data-scenic={scenic || undefined}
    >
      <i className="lamp-halo" />
      <i className="lamp-body" />
      <i className="lamp-lit"><i className="lamp-body" /></i>
      {/* A new inner element for every change: that restarts its animation. */}
      <i className="lamp-flame"><i key={now.count}><i /></i></i>
      {level === 0 && now.change && <i className="lamp-smoke" />}
    </span>
  );
}
