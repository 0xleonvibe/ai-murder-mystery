'use client';

import type { GamePhase } from '@/types/game';

import { useNav, type FileTab, type Screen } from '../nav.ts';
import { canSearch, canTalk, canVote } from './phases.ts';
import { useRoom } from './store.ts';

export type Section = 'search' | 'vote' | 'reveal' | 'table' | 'private' | 'file' | 'script';

/** Where a phase takes place, and where the way back ends. */
export function homeOf(phase: GamePhase): Section {
  if (phase === 'REVEAL') return 'reveal';
  if (canVote(phase)) return 'vote';
  if (canSearch(phase)) return 'search';
  return canTalk(phase) ? 'table' : 'script';
}

/** The tabs of the case file under the names the address knows. */
const FILE_TABS = { clues: 'evidence', people: 'people', timeline: 'timeline', story: 'statements' } as const satisfies Record<string, FileTab>;
export type CaseFileTab = keyof typeof FILE_TABS;

/**
 * Classic rooms borrow the addresses of the detective screens, and with them a back button that works. The map, where
 * every way back ends, is the home of the phase.
 */
const ADDRESS = { table: 'board', private: 'talk', file: 'file', script: 'help' } as const satisfies Partial<Record<Section, Screen>>;

interface Sections {
  section: Section;
  personId?: string;
  placeId?: string;
  /** Whose script was asked for, once the game is over. */
  scriptId?: string;
  tab: CaseFileTab;
  /** What the case file is opened at. */
  focus?: string;
  layers: readonly string[];
  go: (section: Section) => void;
  goHome: () => void;
  openPerson: (id: string) => void;
  openPlace: (id: string) => void;
  /** Only once the game is over. */
  openScript: (id: string) => void;
  openTab: (tab: CaseFileTab, focus?: string) => void;
  openLayer: (id: string) => void;
  closeLayer: (id: string) => void;
  back: () => void;
}

export function useSections(): Sections {
  const { go, screen, params, layers, openLayer, closeLayer, back } = useNav();
  const { room, scenario, you } = useRoom();
  const home = homeOf(room.currentPhase);

  const isOneOf = (all: readonly { id: string }[]) => all.some(({ id }) => id === params.id);
  const personId = screen === 'person' && params.id !== you.assignedCharacterId && isOneOf(scenario.characters) ? params.id : undefined;
  const placeId = screen === 'scene' && home === 'search' && isOneOf(scenario.locations) ? params.id : undefined;
  // Nobody goes anywhere after the end, so the address of a place is free to say whose script it is.
  const scriptId = screen === 'scene' && home === 'reveal' && isOneOf(scenario.characters) ? params.id : undefined;
  const borrowed = screen === 'person' ? 'talk' : scriptId ? 'help' : screen;
  const section = (Object.keys(ADDRESS) as (keyof typeof ADDRESS)[]).find(name => ADDRESS[name] === borrowed) ?? home;
  const tab = screen === 'file' ? (Object.keys(FILE_TABS) as CaseFileTab[]).find(name => FILE_TABS[name] === params.tab) : undefined;

  return {
    section, personId, placeId, scriptId, tab: tab ?? 'clues', focus: screen === 'file' ? params.id : undefined, layers,
    go: next => (next === home || !(next in ADDRESS) ? go('map') : goTo(next as keyof typeof ADDRESS)),
    goHome: () => go('map'),
    openPerson: id => go('person', { id }),
    openPlace: id => go('scene', { id }),
    openScript: id => go('scene', { id }),
    openTab: (next, id) => go('file', { tab: FILE_TABS[next], id }),
    openLayer, closeLayer, back,
  };

  function goTo(next: keyof typeof ADDRESS): void {
    go(ADDRESS[next]);
  }
}
