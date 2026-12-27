'use client';

import type { CSSProperties } from 'react';

import { Dab, feedback, Photo, Pin, Sheet, Slip, Stamp, Stub, Stubs, Studs, useStage, type Layout } from '@/components/kit';
import { cluesOf } from '@/lib/client/classic/clues';
import { useSections } from '@/lib/client/classic/nav';
import { useRoom } from '@/lib/client/classic/store';
import { phaseName } from '@/lib/phases';
import type { LocationPublic } from '@/types/game';

import { NextPhaseStub, useNextPhase } from '../shell/NextPhase';
import { useWait } from '../shell/use-wait';
import './search.css';

const TILTS = [-1.1, .8, .5, -.7, 1, -.4, -.9, .6];

/** 现场图: the places as photographs pinned to a large sheet. Every search of a round costs one of its few chances. */
export function Search() {
  const view = useRoom();
  const { room, scenario } = view;
  const { layout } = useStage();
  const { openPlace, go } = useSections();
  const left = Math.max(0, room.investigationBudget - room.yourSearches.length);
  const isHost = useNextPhase() !== undefined;
  const wait = useWait('带大家往下走。');
  const columns = columnsFor(scenario.locations.length, layout);

  return (
    <Sheet
      spread
      label="现场图"
      footer={
        <Stubs>
          <Stub label="翻案卷" onPress={() => go('file')} />
          <NextPhaseStub />
        </Stubs>
      }
    >
      <div className="classic-search">
        <header className="classic-search-head">
          <div>
            <p className="printed short:hidden">{phaseName(room.currentPhase, room.phaseSequence)}</p>
            <h1 className="classic-talk-title">{left ? '去哪里看看？' : `这一轮搜完了。${isHost ? '' : wait}`}</h1>
          </div>
          <p className="classic-search-left"><span>还能搜</span><Chances left={left} of={room.investigationBudget} /></p>
        </header>
        <ul className="classic-places" style={{ '--columns': columns } as CSSProperties}>
          {scenario.locations.map((place, i) => (
            <li key={place.id}>
              <button type="button" className="classic-place" onClick={() => { feedback('page'); openPlace(place.id); }}>
                <Photo small asset={place.picture} tilt={TILTS[i % TILTS.length]} className="classic-place-photo" />
                <Pin className="classic-place-pin" />
                {room.yourSearches.includes(place.id) && <Stamp chit kind="seen" className="classic-place-stamp" />}
                {room.unfinishedPlaces.includes(place.id) && <Dab className="top-1 right-1 size-[15px]" />}
                <Slip size="caption" title={place.name} sub={known(place, view)} className="classic-place-name" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}

/** How many places can still be searched in this round. */
export function Chances({ left, of }: { left: number; of: number }) {
  return <Studs lit={left} of={of} label={`${left} 处`} className="[--stud:20px]" />;
}

function known(place: LocationPublic, view: Parameters<typeof cluesOf>[0]): string | undefined {
  if (view.room.unfinishedPlaces.includes(place.id)) return '还有没看过的';
  const count = cluesOf(view).filter(clue => clue.foundAt === place.name).length;
  return count ? `已有 ${count} 条线索` : undefined;
}

/** So that the photographs come out as large as the sheet allows. */
function columnsFor(count: number, layout: Layout): number {
  if (layout === 'tall') return count > 1 ? 2 : 1;
  if (layout === 'short') return Math.min(count, 4);
  return count <= 3 ? count : Math.ceil(count / 2);
}
