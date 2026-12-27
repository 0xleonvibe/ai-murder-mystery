'use client';

import { useEffect, useRef } from 'react';

import { Plate, Rail } from '@/components/kit';
import { Boundary } from '@/components/shared/Boundary';
import { SettingsLayer } from '@/components/shared/settings';
import { SpoiltPage } from '@/components/shared/SpoiltPage';
import { useConnection } from '@/lib/client/case-store';
import { notify } from '@/lib/client/feed';
import { useMoment } from '@/lib/client/moments';
import { useNav, type Place } from '@/lib/client/nav';
import { useUnseen } from '@/lib/client/unseen';
import { useKeyboardInset } from '@/lib/client/use-keyboard-inset';

import { Assistant } from '../assistant';
import { Board } from '../board';
import { Dossier } from '../dossier';
import { CaseMap } from '../map';
import { Scene } from '../scene';
import { Interview, LineUp } from '../talk';
import { useView } from '../useView';
import { SECTIONS } from './sections';
import { Turn } from './Turn';
import { useSettled } from './useSettled';

/** The two acts: five sections that can be visited in any order, the navigation between them and the standing plate. */
export function Investigation() {
  const nav = useNav();
  const { screen, params } = nav;
  const typing = useKeyboardInset() > 0;
  return (
    <>
      <Turn id={(screen === 'scene' || screen === 'person') && params.id ? params.id : screen}>
        <Boundary fallback={retry => <SpoiltPage onRetry={retry} />}><Current place={nav} /></Boundary>
      </Turn>
      {!typing && <Furniture />}
      <SettingsLayer />
    </>
  );
}

function Current({ place: { screen, params } }: { place: Place }) {
  switch (screen) {
    case 'map': return <CaseMap />;
    case 'scene': return <Scene sceneId={params.id} />;
    case 'talk': return <LineUp />;
    case 'person': return <Interview characterId={params.id} />;
    case 'file': return <Dossier tab={params.tab} focus={params.id} />;
    case 'board': return <Board deductionId={params.id} />;
    case 'help': return <Assistant />;
  }
}

/** What stays where it is while the pages change. It tells nothing before the player has been shown it. */
function Furniture() {
  const { screen, section, go, openLayer } = useNav();
  const connection = useConnection();
  // This one is shown right on the plate.
  const isSetback = useMoment(({ moment }) => moment?.kind === 'effect' && moment.effect === 'credibility_lost');
  const { canAdvance, credibility, progress } = useSettled(useView(), isSetback);
  const unseen = useSettled(useUnseen());

  const known = useRef(credibility);
  useEffect(() => {
    if (known.current === 0 && credibility > 0) notify('信誉回来了，又可以当面对质了');
    known.current = credibility;
  }, [credibility]);

  return (
    <>
      <Rail items={SECTIONS.map(({ id, label }) => ({ id, label, fresh: id !== 'help' && id !== section && unseen[id].length > 0 }))} current={section} onGo={id => go(id)} />
      <Plate
        key={progress.contradictions} // a contradiction has just been played, with the stud it was worth
        credibility={credibility}
        progress={progress.gate}
        onProgress={canAdvance && screen !== 'map' ? () => go('map') : undefined} // the way on starts there
        status={connection === 'reconnecting' ? '断线，正在重连' : undefined}
        onSettings={() => openLayer('settings')}
      />
    </>
  );
}
