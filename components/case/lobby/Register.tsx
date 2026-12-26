'use client';

import { useEffect, useState, type CSSProperties } from 'react';

import { Rule } from '@/components/kit';
import { audio } from '@/lib/client/audio';
import { MAX_DETECTIVES } from '@/lib/limits';
import { numeral } from '@/lib/numerals';
import type { DetectiveView } from '@/types/case';

/** The volume has to be open before anybody can sign, and there is only one pen. */
const FIRST_MS = 520, NEXT_MS = 420;

interface RegisterProps {
  detectives: DetectiveView[];
  /** When the register was opened. Turning the device builds it anew, and nobody signs twice. */
  openedAt: number;
}

/** 名册: whoever comes in signs on the next line. */
export function Register({ detectives, openedAt }: RegisterProps) {
  const [here] = useState(detectives.length);
  const [openFor] = useState(() => Date.now() - openedAt);
  const lines = Array.from({ length: Math.max(MAX_DETECTIVES, detectives.length) }, (_, i) => detectives.at(i));
  return (
    <section aria-labelledby="register" className="register">
      <h3 id="register" className="printed compact:sr-only">名册</h3>
      <Rule className="mt-2 compact:hidden" />
      <ol>
        {lines.map((person, i) => (
          <li key={person?.publicId ?? i} data-away={(person && !person.connected) || undefined}>
            <span aria-hidden className="register-number">{numeral(i + 1)}</span>
            {person
              ? <Entry person={person} delay={i < here ? FIRST_MS + i * NEXT_MS - openFor : 0} />
              : i === detectives.length && <span className="register-next">等人签到</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A negative delay: has been written already. */
function Entry({ person: { name, isHost, isSelf, connected }, delay }: { person: DetectiveView; delay: number }) {
  useEffect(() => {
    if (delay < 0) return;
    const pen = setTimeout(() => audio.play('record'), delay);
    return () => clearTimeout(pen);
  }, [delay]);
  const notes = [isHost && '带队', isSelf && '你', !connected && '掉线'].filter(Boolean).join('，');
  return (
    <>
      <span className="signature" style={{ '--letters': [...name].length, '--delay': `${delay}ms` } as CSSProperties}><span><b>{name}</b></span></span>
      {notes && <small>{notes}</small>}
    </>
  );
}
