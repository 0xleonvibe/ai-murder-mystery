import type { CSSProperties, Key, ReactNode } from 'react';

import { Paper, Pin } from '@/components/kit';

import './Timeline.css';

interface Hour {
  key: Key;
  time: string;
  /** Minutes since the one before: the more of them, the more cord between the two. */
  since?: number;
  /** What happened. */
  event?: ReactNode;
  /** What is said about it. */
  claims?: ReactNode;
}

/** 时间线: one cord with everything that happened tied to it, in order. Where there is room for it, what is said stands across from what is known. */
export function Timeline({ hours }: { hours: readonly Hour[] }) {
  return (
    <ol className="timeline" data-claims={hours.some(({ claims }) => claims) || undefined}>
      {hours.map(({ key, time, since = 0, event, claims }) => (
        <li key={key} className="timeline-hour" style={{ '--since': since } as CSSProperties}>
          <Paper cut="chit" className="timeline-time"><Pin className="timeline-pin" /><time>{time}</time></Paper>
          {event && <div className="timeline-event">{event}</div>}
          {claims && <div className="timeline-claims">{claims}</div>}
        </li>
      ))}
    </ol>
  );
}
