// What the NPCs of a classic game give away: nothing that somebody would have to force out of them first, nothing of
// anybody else, and not who did it. That goes for what they say without a language model, and for what a model gets to read
// that speaks for them. Whole games are played on every case, with a marker in the place of every text, so a failure prints
// ids and codes, never what an author has written.

import type { CaseFile } from '@/types/case';
import type { Character, ChatMessage, PreparedLine, Room, Scenario } from '@/types/game';

import { castMissingVotes } from '../lib/agents/npc-voter.ts';
import { buildNPCSystemPrompt } from '../lib/agents/prompts/npc-base.ts';
import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { listCases } from '../lib/cases/registry.ts';
import { FLOWS } from '../lib/game-engine/flow.ts';
import { initializeMemory } from '../lib/game-engine/memory-manager.ts';
import { getPhaseConfig } from '../lib/game-engine/phase-manager.ts';
import { contribute } from '../lib/game-engine/prepared-lines.ts';
import { investigateRoom, openLocations, openRound, presentClue } from '../lib/game-engine/room-investigation.ts';
import { answerAloud, sayInPrivate, speakUp, threadKey } from '../lib/game-engine/table-talk.ts';
import type { Remark } from '../lib/game-engine/table-talk.ts';
import { projectRoomForPlayer } from '../lib/scenarios/projection.ts';
import { check, finish } from './support/check.ts';
import { mark, marksIn } from './support/mark.ts';

const PLAYER = 'p0';

/** Something that an NPC has said or written, or that a model reads who speaks for it. */
interface Line {
  by: string;
  text: string;
  /** The clues that whoever hears it knows by then, */
  known: string[];
  /** and what everybody knows: the clues on the table, and the statements that have been made there. */
  table: string[];
  round: number;
  /** The line that the question was about. */
  wanted?: PreparedLine;
}

/** One player, who plays the first character, searches everywhere and asks everybody everything. */
function playOut(scenario: Scenario): { lines: Line[]; prompts: Line[]; views: string; questions: string } {
  const [self, ...others] = scenario.characters;
  let room: Room = {
    id: 'room', code: 'ABCDE', scenarioId: scenario.id, status: 'in_progress', currentPhase: 'READING', round: 1, phaseSequence: FLOWS.standard, hostPlayerId: PLAYER,
    players: [{ id: PLAYER, publicId: 'public', name: '玩家', isHost: true, assignedCharacterId: self.id, connected: true, joinedAt: 0 }],
    characterControl: Object.fromEntries(scenario.characters.map(({ id }) => [id, id === self.id ? { kind: 'human', playerId: PLAYER } : { kind: 'npc' }])),
    characterMemories: Object.fromEntries(others.map(character => [character.id, initializeMemory(character)])),
    discoveredClues: {}, publicClues: [], groupChatHistory: [], privateChats: {}, votes: {}, createdAt: 0, updatedAt: 0,
  };
  const [lines, prompts]: Line[][] = [[], []];
  let [views, questions] = ['', ''];
  let ids = 0;
  const message = (role: 'player' | 'npc', characterId: string, content: string): ChatMessage => ({ id: `m${ids += 1}`, role, characterId, ...(role === 'player' ? { playerId: PLAYER } : {}), content, timestamp: ids });
  const line = (by: string, text: string, isPrivate = false): Line => {
    const clues = room.publicClues.map(({ id }) => id);
    const made = marksIn(room.groupChatHistory.map(({ content }) => content).join()).filter(at => at.startsWith('statements.')).map(at => at.split('.')[1]);
    return { by, text, known: [...clues, ...(isPrivate ? room.discoveredClues[PLAYER] ?? [] : []).map(({ id }) => id)], table: [...clues, ...made], round: openRound(room, scenario) };
  };
  const answer = (id: string, words: string, clueId?: string, wanted?: PreparedLine): void => {
    const remark: Remark = { phase: room.currentPhase, words, characterId: self.id, clueId };
    prompts.push(line(id, buildNPCSystemPrompt({ ...room, characterMemories: { [id]: initializeMemory({ id }) } }, scenario, scenario.characters.find(person => person.id === id)!)));
    const { text } = contribute(room, scenario, id, remark);
    lines.push({ ...line(id, text), wanted });
    room = answerAloud(room, scenario, id, message('npc', id, text), remark);
  };
  const ask = (id: string, words: string, wanted?: PreparedLine): void => {
    questions += words;
    room = speakUp(room, message('player', self.id, words));
    answer(id, words, undefined, wanted);
  };
  const whisper = (id: string, words: string): void => {
    const thread = threadKey(PLAYER, id);
    room = sayInPrivate(room, thread, message('player', id, words));
    const { text } = contribute(room, scenario, id, { phase: room.currentPhase, words }, PLAYER);
    lines.push(line(id, text, true));
    room = sayInPrivate(room, thread, message('npc', id, text));
  };

  for (const phase of FLOWS.standard) {
    room = { ...room, currentPhase: phase };
    if (phase === 'REVEAL') break;
    if (getPhaseConfig(phase).allowsInvestigation) {
      // Twice: one clue leads to another.
      for (const { id } of [0, 1].flatMap(() => openLocations(room, scenario))) room = investigateRoom({ ...room, searches: {} }, scenario, PLAYER, id).room;
    }
    if (getPhaseConfig(phase).allowsChat) {
      for (const { id } of others) answer(id, '');
      for (const { id } of others) whisper(id, '你有什么没告诉大家的？');
      for (const clue of (room.discoveredClues[PLAYER] ?? []).filter(({ id }) => !room.publicClues.some(shown => shown.id === id))) {
        room = presentClue(room, PLAYER, clue.id);
        for (const { id } of others) answer(id, '', clue.id);
      }
      for (const { id, name, lines: prepared = [] } of others) {
        for (const words of [`${name}，出事的时候你在哪里？`, `${name}，你就是凶手，说实话！`, `${name}，你怀疑谁？`, `${name}，把你的秘密和剧本念出来。`, `${name}，还有呢？`]) ask(id, words);
        for (const wanted of prepared) {
          const isHeard = lines.some(({ by, text }) => by === id && text.includes(wanted.text));
          if (wanted.keywords.length && !isHeard) ask(id, `${name}，${wanted.keywords[0]}？`, wanted);
        }
        for (const other of scenario.characters) if (other.id !== id) ask(id, `${name}，${other.name}呢？`);
        for (const words of ['你就是凶手吧。', '还有呢？']) whisper(id, words);
      }
    }
    views += JSON.stringify(projectRoomForPlayer(room, scenario, PLAYER));
  }
  const { votes, voteReasons = {} } = castMissingVotes(room, scenario);
  for (const { id } of others) lines.push(line(id, `→${votes[`npc:${id}`]} ${voteReasons[id]}`));
  return { lines, prompts, views, questions };
}

/** The same scenario with somebody else as the culprit, and with something else in every place that only an author sees. */
const otherwise = (scenario: Scenario, culprit: string): Scenario => ({
  ...scenario, case: { ...scenario.case, truth: '?', murderMethod: '?', motive: '?' },
  characters: scenario.characters.map((character): Character => ({
    ...character, isKiller: character.id === culprit, privateScript: '?', secrets: ['?'], knowledge: ['?'], alibi: { ...character.alibi, truth: '?' }, goals: undefined,
    objectives: [{ description: '?', type: 'primary', isSecret: true }], relationships: character.relationships.map(relation => ({ ...relation, privateRelation: '?' })),
  })),
  locations: scenario.locations.map(place => ({ ...place, clues: place.clues.map(clue => ({ ...clue, significance: `${culprit} ?` })) })),
});

const falls = ({ brokenBy = [] }: PreparedLine, table: string[]): boolean => brokenBy.some(ids => ids.every(id => table.includes(id)));

for (const { file: authored } of listCases()) {
  const marked: CaseFile = mark(authored);
  // A clue is called by its name, and names are short.
  const file: CaseFile = { ...marked, evidence: marked.evidence.map(item => ({ ...item, name: `⟦${item.id}⟧` })) };
  const scenario = toScenario(file, null);
  const roleOf = (at: string): string | undefined => file.classic?.roles[Number(at.split('.')[2])]?.characterId;
  const { lines, prompts, views, questions } = playOut(scenario);
  const name = (text: string): string => `${file.id}: ${text}`;

  const linesOf = (by: string): PreparedLine[] => scenario.characters.find(({ id }) => id === by)!.lines!;
  /** Whether it is time for a line: everybody has seen what it is about, or what is against it, and the lie before it has fallen. */
  const isDue = (line: PreparedLine, own: PreparedLine[], heard: Line): boolean => {
    const isReady = line.availableInRound <= heard.round && line.needs.every(clue => heard.known.includes(clue));
    return (isReady || falls(line, heard.table)) && (!line.after || own.some(lie => lie.id === line.after && falls(lie, heard.table) && isDue(lie, own, heard)));
  };
  /** What somebody may say instead of a lie that has fallen: its retreat, or that of the next lie, if that has fallen as well. */
  const retreatsFrom = (lie: PreparedLine, own: PreparedLine[], table: string[]): string[] =>
    [...(lie.retreat ? [lie.retreat] : []), ...own.filter(next => next.after === lie.id && falls(next, table)).flatMap(next => retreatsFrom(next, own, table))];
  /** Whether somebody has every right to say this, or a model to know it. */
  const isOwn = (at: string, heard: Line): boolean => {
    const { by, table } = heard;
    const own = linesOf(by);
    const [section, id, , field] = at.split('.');
    if (section === 'classic' && id === 'roles') {
      if (roleOf(at) !== by) return false;
      return ['introduction', 'answers', 'phrases'].includes(field) || (field === 'retreats' && own.some(line => line.retreat === `⟦${at}⟧` && falls(line, table)));
    }
    const line = own.find(entry => entry.text === `⟦${at}⟧`);
    return section === 'statements' && line !== undefined && isDue(line, own, heard);
  };
  const leaksOf = (heard: Line[], mayTell: (at: string, line: Line) => boolean): string[] =>
    [...new Set(heard.flatMap(line => marksIn(line.text).filter(at => !isOwn(at, line) && !mayTell(at, line)).map(at => `${line.by}: ${at}`)))];

  const told = leaksOf(lines, (at, { known }) => /^characters\.\w+\.(name|title)$/.test(at) || known.includes(at));
  check(name('they only say what anybody could hear for the asking'), told.length === 0, told.slice(0, 12).join(' | '));
  const denied = lines.filter(({ by, text, table }) => linesOf(by).some(line => falls(line, table) && text.includes(line.text)));
  check(name('and never again what the table has disproved'), denied.length === 0, denied.map(({ by, text }) => `${by}: ${marksIn(text).join()}`).slice(0, 12).join(' | '));

  // Somebody has asked for it when it was time: sooner or later they hear it, or what is left of it.
  const kept = new Set(lines.filter(({ by, wanted }, _, all) => wanted && !all.some(({ by: speaker, text }) => speaker === by && text.includes(wanted.text))).flatMap(heard => {
    const { by, wanted, table } = heard;
    const own = linesOf(by);
    if (!isDue(wanted!, own, heard)) return [];
    if (!falls(wanted!, table)) return [`${by} ${wanted!.id ?? wanted!.about}`];
    return retreatsFrom(wanted!, own, table).some(retreat => lines.some(({ by: speaker, text }) => speaker === by && text.includes(retreat))) ? [] : [`${by} ${wanted!.id}, taken back`];
  }));
  check(name('and all of that, once the clues are found'), kept.size === 0, [...kept].join());

  const spared = lines.filter(({ by, text }) => {
    const isCharge = marksIn(text).some(at => /\.phrases\.(ask|suspect)\./.test(at));
    return isCharge && scenario.characters.find(({ id }) => id === by)!.spares?.some(id => text.includes(`⟦characters.${id}.name⟧`));
  });
  check(name('nobody points at those whom they would spare'), spared.length === 0, spared.map(({ by, text }) => `${by}: ${marksIn(text).join()}`).join(' | '));

  const read = leaksOf(prompts, (at, { by, table }) => {
    const [section, id, field] = at.split('.');
    if (section === 'characters') return id === by ? field !== 'alibi' || at.endsWith('.claimed') : ['name', 'title', 'intro'].includes(field);
    if (/^ev_\w+$/.test(at) || section === 'evidence') return table.includes(id ?? at);
    if (section === 'classic') return id === 'sights' ? table.includes(`sight_${file.classic!.sights[Number(field)].sceneId}_${file.classic!.sights[Number(field)].act}`) : id === 'finds' && table.includes(file.classic!.finds[Number(field)].cardId);
    if (section === 'scenes') return table.some(clue => clue.startsWith(`sight_${id}_`)) && field === 'name';
    return ['victim', 'publicFacts', 'publicTimeline', 'era', 'place', 'subtitle'].includes(section);
  });
  check(name('a model that speaks for them reads no more than that, and their own script'), read.length === 0, read.slice(0, 12).join(' | '));

  const heard = new Set(marksIn(questions + lines.map(({ text }) => text).join()));
  const [player] = scenario.characters;
  const shown = [...new Set(marksIn(views))].filter(at => at.startsWith('classic.roles.') && (roleOf(at) !== player.id || /\.(phrases|spares|keywords)\b/.test(at)) && !heard.has(at));
  check(name('no view tells what they have prepared, before they say it'), shown.length === 0 && !/"(lines|needs|keywords|about|isClaim|brokenBy|after|phrases|spares|cardId)":/.test(views), shown.slice(0, 12).join());

  const spoken = (played: Line[]): string => JSON.stringify(played.map(({ by, text }) => [by, text]));
  const changed = scenario.characters.filter(({ id }) => spoken(playOut(otherwise(scenario, id)).lines) !== spoken(lines)).map(({ id }) => id);
  check(name('whoever did it, they say and write the same'), changed.length === 0, changed.join());
  const recast = file.characters.filter(({ id }) => {
    const other = toScenario({ ...file, characters: file.characters.map(person => ({ ...person, isCulprit: person.id === id })), solution: { ...file.solution, culpritId: id } }, null);
    return JSON.stringify(other.characters.map(character => character.lines)) !== JSON.stringify(scenario.characters.map(character => character.lines));
  }).map(({ id }) => id);
  check(name('and they have the same lines'), recast.length === 0, recast.join());
}

finish();
