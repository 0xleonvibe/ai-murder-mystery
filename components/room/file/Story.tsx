'use client';

import { Photo, SheetHead, Tied, Words } from '@/components/kit';
import { useRoom } from '@/lib/client/classic/store';

import { Prose } from '../shell/Prose';

/** 案情: what happened, as far as everybody knows. */
export function Story() {
  const { title, description, setting, case: facts } = useRoom().scenario;
  const lines = [['受害人', facts.victim], ['出了什么事', facts.causeOfDeath], ['何时', facts.timeOfDeath], ['何地', facts.crimeScene]].filter(([, value]) => value);
  return (
    <article className="classic-story">
      <div className="classic-story-column">
        <header>
          <p className="printed"><Words text={[setting.era, setting.location].filter(Boolean).join(' · ')} /></p>
          <SheetHead title={title} />
          <Prose text={description} />
        </header>
        <section>
          {setting.atmosphere && <Prose text={setting.atmosphere} />}
          {setting.backgroundStory && setting.backgroundStory !== description && <Prose text={setting.backgroundStory} />}
        </section>
      </div>
      <div className="classic-story-column">
        {setting.picture && <Photo asset={setting.picture} tone="print" tilt={-0.8} className="classic-story-photo" />}
        <dl className="classic-facts">
          {lines.map(([label, value]) => <div key={label}><dt>{label}</dt><dd><Tied text={value} /></dd></div>)}
        </dl>
      </div>
    </article>
  );
}
