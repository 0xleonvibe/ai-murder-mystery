'use client';

import { feedback, Portrait, ScrollFade, Tied, useVoice, Words } from '@/components/kit';
import type { VoiceClip } from '@/types/case';

import './FatesPage.css';
import type { Role } from './roles';

interface Fate {
  role: Role;
  text: string;
  voice?: VoiceClip;
}

interface FatesPageProps {
  fates: Fate[];
  current: number;
  onSelect: (index: number) => void;
}

/** 每个人后来怎样: one after the other, with their photographs in a row to turn back to. */
export function FatesPage({ fates, current, onSelect }: FatesPageProps) {
  const { role, text, voice } = fates[current];
  useVoice(voice);
  return (
    <article>
      <ScrollFade axis="x" className="fates-row">
        <ul>
          {fates.map(({ role: { id, name, sprites, portrait } }, i) => (
            <li key={id}>
              <button type="button" aria-label={name} aria-current={i === current || undefined} onClick={() => { feedback('page'); onSelect(i); }}>
                <Portrait sprites={sprites} painting={portrait} tilt={i % 2 ? 1.5 : -1.8} className="[--border:3px]" />
              </button>
            </li>
          ))}
        </ul>
      </ScrollFade>
      <div key={role.id} aria-live="polite" className="fates-one">
        <h1><b className="woodtype text-title"><Words text={role.name} /></b><small><Words text={role.title} /></small></h1>
        <p><Tied text={text} /></p>
      </div>
    </article>
  );
}
