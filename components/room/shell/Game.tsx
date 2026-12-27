'use client';

import { AnimatePresence, useIsPresent } from 'motion/react';
import type { ReactNode } from 'react';

import { Layer, Rail } from '@/components/kit';
import { Boundary } from '@/components/shared/Boundary';
import { SettingsLayer } from '@/components/shared/settings';
import { SpoiltPage } from '@/components/shared/SpoiltPage';
import { useAdvanceByClock } from '@/lib/client/classic/clock';
import { homeOf, useSections, type Section } from '@/lib/client/classic/nav';
import { useUnread } from '@/lib/client/classic/seen';
import { useRoom } from '@/lib/client/classic/store';
import { useKeyboardInset } from '@/lib/client/use-keyboard-inset';

import { CaseFile } from '../file/CaseFile';
import { ClueLayer } from '../file/ClueLayer';
import { PresentLayer } from '../file/PresentLayer';
import { Reveal } from '../reveal/Reveal';
import { Script } from '../script/Script';
import { Scripts } from '../script/Scripts';
import { Place } from '../search/Place';
import { Search } from '../search/Search';
import { LineUp } from '../talk/LineUp';
import { Private } from '../talk/Private';
import { Table } from '../talk/Table';
import { Vote } from '../vote/Vote';
import { Agenda } from './Agenda';
import { Backdrop } from './Backdrop';
import { PhaseKey } from './PhaseKey';
import { RoomPlate } from './RoomPlate';

const LABELS: Record<Section, string> = { search: '搜证', vote: '投票', reveal: '真相', table: '圆桌', private: '私谈', file: '案卷', script: '剧本' };
const ALWAYS: Section[] = ['table', 'private', 'file', 'script'];

/** From the scripts to the truth: the sections of the game, the navigation between them and the standing plate. */
export function Game() {
  const { room: { code, currentPhase, voteRevoteCount }, scenario } = useRoom();
  const { section: chosen, personId, placeId, layers, go, openLayer, closeLayer } = useSections();
  const unread = useUnread();
  // Wherever somebody was when the game ended, or comes back to afterwards: first the end is played.
  const section = unread.verdict ? 'reveal' : chosen;
  const subject = section === 'search' ? placeId : section === 'private' ? personId : undefined;
  const typing = useKeyboardInset() > 0;
  useAdvanceByClock();

  const home = homeOf(currentPhase);
  const items = (ALWAYS.includes(home) ? ALWAYS : [home, ...ALWAYS]).map(id => ({
    id,
    label: LABELS[id],
    fresh: id !== section && ((id === 'table' && unread.table) || (id === 'private' && unread.people.length > 0) || (id === 'file' && unread.clues)),
  }));

  const page = () => {
    switch (section) {
      case 'search': return placeId ? <Place placeId={placeId} /> : <Search />;
      case 'vote': return <Vote key={voteRevoteCount} />; // a new paper for every ballot
      case 'reveal': return <Reveal />;
      case 'file': return <CaseFile />;
      case 'script': return home === 'reveal' ? <Scripts /> : <Script />;
      case 'private': return personId ? <Private personId={personId} /> : <LineUp />;
      default: return <Table />;
    }
  };

  return (
    <main className="classic-screen">
      <Backdrop asset={scenario.setting.picture} blur dim={0.4} />
      {/* Pages with different keys slide over each other, see <Sheet>. */}
      <AnimatePresence>
        <Page key={subject ?? section}>{page()}</Page>
      </AnimatePresence>
      {!typing && <Rail items={items} current={section} onGo={go} />}
      {!typing && <RoomPlate onSettings={() => openLayer('settings')}><PhaseKey onPress={() => openLayer('agenda')} /></RoomPlate>}
      <PresentLayer />
      <ClueLayer />
      <Layer open={layers.includes('agenda')} title="这一局" onClose={() => closeLayer('agenda')}><Agenda /></Layer>
      <SettingsLayer classic={code} />
    </main>
  );
}

/** Whoever goes back at once has the page that is leaving still on top, and it must not take the next touch. */
function Page({ children }: { children: ReactNode }) {
  const isHere = useIsPresent();
  return (
    <div inert={!isHere} className="contents">
      <Boundary fallback={retry => <SpoiltPage onRetry={retry} />}>{children}</Boundary>
    </div>
  );
}
