'use client';

import { useState } from 'react';

import { Art, feedback, Lamp, Paper, Sprite, Tied } from '@/components/kit';
import { usePending } from '@/lib/client/case-store';
import type { CaseView } from '@/types/case';

import './Company.css';

/** How much has been done. With everything that happens the assistant thinks of something else. */
function stepsDone({ scenes, suspects, evidence, statements, facts, progress }: CaseView): number {
  const done = [
    ...scenes.map(scene => scene.visited), ...scenes.flatMap(scene => scene.hotspots.map(hotspot => hotspot.done)),
    ...suspects.map(person => person.met), ...suspects.flatMap(person => person.topics.map(topic => topic.done)),
    ...evidence.flatMap(item => item.points.map(point => point.text !== undefined)),
  ].filter(Boolean).length;
  return done + evidence.length + statements.length + facts.length + progress.contradictions;
}

/** More letters than this are a lot for the note on a small screen. */
const LONG = 60;

/** The assistant by the lamp, with something to say while there is nothing to do. A tap gets another sentence. */
export function Company({ view }: { view: CaseView }) {
  const { assets, case: { assistant } } = view;
  const thinking = usePending();
  const [taps, setTaps] = useState(0);
  const sentences = [assistant.intro, ...assistant.banter];
  const said = sentences[(stepsDone(view) + taps) % sentences.length];
  const goOn = () => {
    feedback('page');
    setTaps(taps + 1);
  };
  return (
    <>
      {assets && <Art asset={assets.keyart} blur dim={0.62} />}
      <Sprite sprites={assets?.sprites[assistant.id]} emotion={taps ? 'smile' : 'neutral'} align="aside" speaking={!thinking} className="company-figure" />
      <button type="button" aria-label={`听${assistant.name}说句话`} className="company" onClick={goOn}>
        <Paper key={said} cut="chit" role="status" className="company-note" data-long={said.length > LONG || undefined}><Tied text={said} /></Paper>
        <span className="company-light"><Lamp scenic busy={thinking} size="min(100cqh, var(--lamp))" className="company-lamp" /></span>
      </button>
    </>
  );
}
