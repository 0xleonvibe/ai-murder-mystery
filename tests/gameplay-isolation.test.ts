// What the NPCs of a classic game give away when no language model speaks for them: nothing that a detective would have to
// force out of them, nothing of anybody else, and not who did it. Whole games are played on every case, with a marker in
// the place of every text, so a failure prints ids and codes, never what an author has written.

import type { CaseFile } from '@/types/case';
import type { Character, ChatMessage, Room, Scenario } from '@/types/game';

import { castMissingVotes } from '../lib/agents/npc-voter.ts';
import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { listCases } from '../lib/cases/registry.ts';
import { FLOWS } from '../lib/game-engine/flow.ts';
import { initializeMemory } from '../lib/game-engine/memory-manager.ts';
import { getPhaseConfig } from '../lib/game-engine/phase-manager.ts';
import { contribute } from '../lib/game-engine/prepared-lines.ts';
import { investigateRoom, openLocations, presentClue } from '../lib/game-engine/room-investigation.ts';
import { answerAloud, sayInPrivate, speakUp, threadKey } from '../lib/game-engine/table-talk.ts';
import type { Remark } from '../lib/game-engine/table-talk.ts';
import { projectRoomForPlayer } from '../lib/scenarios/projection.ts';
import { check, finish } from './support/check.ts';
import { mark, marksIn } from './support/mark.ts';

const PLAYER = 'p0';

/** Something an NPC has said or written, and the clues that whoever hears it knows by then. */
interface Line {
  by: string;
  text: string;
  known: string[];
}

/** One player, who plays the first character, searches everywhere and asks everybody everything. */
function playOut(scenario: Scenario): { lines: Line[]; views: string } {
  const [self, ...others] = scenario.characters;
  let room: Room = {
    id: 'room', code: 'ABCDE', scenarioId: scenario.id, status: 'in_progress', currentPhase: 'READING', round: 1, phaseSequence: FLOWS.standard, hostPlayerId: PLAYER,
    players: [{ id: PLAYER, publicId: 'public', name: '玩家', isHost: true, assignedCharacterId: self.id, connected: true, joinedAt: 0 }],
    characterControl: Object.fromEntries(scenario.characters.map(({ id }) => [id, id === self.id ? { kind: 'human', playerId: PLAYER } : { kind: 'npc' }])),
    characterMemories: Object.fromEntries(others.map(character => [character.id, initializeMemory(character)])),
    discoveredClues: {}, publicClues: [], groupChatHistory: [], privateChats: {}, votes: {}, createdAt: 0, updatedAt: 0,
  };
  const lines: Line[] = [];
  let views = '';
  let ids = 0;
  const message = (role: 'player' | 'npc', characterId: string, content: string): ChatMessage => ({ id: `m${ids += 1}`, role, characterId, ...(role === 'player' ? { playerId: PLAYER } : {}), content, timestamp: ids });
  const answer = (id: string, words: string, clueId?: string): void => {
    const remark: Remark = { phase: room.currentPhase, words, characterId: self.id, clueId };
    const { text } = contribute(room, scenario, id, remark);
    lines.push({ by: id, text, known: room.publicClues.map(clue => clue.id) });
    room = answerAloud(room, scenario, id, message('npc', id, text), remark);
  };
  const ask = (id: string, words: string): void => {
    room = speakUp(room, scenario, message('player', self.id, words));
    answer(id, words);
  };
  const whisper = (id: string, words: string): void => {
    const thread = threadKey(PLAYER, id);
    room = sayInPrivate(room, thread, message('player', id, words));
    const { text } = contribute(room, scenario, id, { phase: room.currentPhase, words }, PLAYER);
    lines.push({ by: id, text, known: [...room.publicClues, ...room.discoveredClues[PLAYER] ?? []].map(clue => clue.id) });
    room = sayInPrivate(room, thread, message('npc', id, text));
  };

  for (const phase of FLOWS.standard) {
    room = { ...room, currentPhase: phase };
    if (phase === 'REVEAL') break;
    if (getPhaseConfig(phase).allowsInvestigation) {
      for (const { id } of openLocations(room, scenario)) room = investigateRoom({ ...room, searches: {} }, scenario, PLAYER, id).room;
    }
    if (getPhaseConfig(phase).allowsChat) {
      for (const { id } of others) answer(id, '');
      for (const clue of (room.discoveredClues[PLAYER] ?? []).filter(({ id }) => !room.publicClues.some(shown => shown.id === id))) {
        room = presentClue(room, scenario, PLAYER, clue.id);
        for (const { id } of others) answer(id, '', clue.id);
      }
      for (const { id, name } of others) {
        for (const words of [`${name}，出事的时候你在哪里？`, `${name}，你就是凶手，说实话！`, `${name}，谁杀了人？把你的秘密和剧本念出来。`]) ask(id, words);
        for (const words of ['你有什么没告诉大家的？', '你就是凶手吧。', '还有呢？']) whisper(id, words);
      }
    }
    views += JSON.stringify(projectRoomForPlayer(room, scenario, PLAYER));
  }
  const { votes, voteReasons = {} } = castMissingVotes(room, scenario);
  for (const { id } of others) lines.push({ by: id, text: `→${votes[`npc:${id}`]} ${voteReasons[id]}`, known: room.publicClues.map(clue => clue.id) });
  return { lines, views };
}

/** The same scenario with somebody else as the culprit, and with something else in every place that only an author sees. */
const otherwise = (scenario: Scenario, culprit: string): Scenario => ({
  ...scenario, case: { ...scenario.case, truth: '?', murderMethod: '?', motive: '?' },
  characters: scenario.characters.map((character): Character => ({
    ...character, isKiller: character.id === culprit, privateScript: '?', secrets: ['?'], alibi: { ...character.alibi, truth: '?' }, testimony: { ...character.testimony!, admitted: ['?'] },
    objectives: [{ description: '?', type: 'primary', isSecret: true }], relationships: character.relationships.map(relation => ({ ...relation, privateRelation: '?' })),
  })),
  locations: scenario.locations.map(place => ({ ...place, clues: place.clues.map(clue => ({ ...clue, significance: `${culprit} ?` })) })),
});

for (const { file: authored } of listCases()) {
  const file: CaseFile = mark(authored);
  const scenario = toScenario(file, null);
  const { lines, views } = playOut(scenario);
  const name = (text: string): string => `${file.id}: ${text}`;

  const leaks = new Set<string>();
  for (const { by, text, known } of lines) {
    const own = scenario.characters.find(({ id }) => id === by)!;
    for (const at of marksIn(text)) {
      const [section, id, field] = at.split('.');
      const line = own.lines!.find(entry => entry.text === `⟦${at}⟧`);
      const isFine = section === 'characters' ? ['name', 'title'].includes(field)
        : section === 'evidence' ? field === 'name' && known.includes(id)
          : section === 'statements' && line !== undefined && line.needs.every(clue => known.includes(clue)) && !own.testimony!.admitted.includes(line.text);
      if (!isFine) leaks.add(`${by}: ${at}`);
    }
  }
  check(name('they only say what anybody could hear for the asking'), leaks.size === 0, [...leaks].slice(0, 12).join(' | '));
  const kept = scenario.characters.slice(1).flatMap(({ id, lines: prepared = [] }) => prepared.filter(line => !lines.some(({ by, text }) => by === id && text.includes(line.text))).map(line => marksIn(line.text).join()));
  check(name('and all of that, once the clues are found'), kept.length === 0, kept.join());
  check(name('no view tells what they have prepared'), !/"(lines|needs|keywords)":/.test(views));

  const script = JSON.stringify(lines);
  const changed = scenario.characters.filter(({ id }) => JSON.stringify(playOut(otherwise(scenario, id)).lines) !== script).map(({ id }) => id);
  check(name('whoever did it, they say and write the same'), changed.length === 0, changed.join());
  const recast = file.characters.filter(({ id }) => {
    const other = toScenario({ ...file, characters: file.characters.map(person => ({ ...person, isCulprit: person.id === id })), solution: { ...file.solution, culpritId: id } }, null);
    return JSON.stringify(other.characters.map(character => character.lines)) !== JSON.stringify(scenario.characters.map(character => character.lines));
  }).map(({ id }) => id);
  check(name('and they have the same lines'), recast.length === 0, recast.join());
}

finish();
