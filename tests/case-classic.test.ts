// Classic mode plays the same cases as detective mode: what the adapter makes of a case is valid and solvable, evidence
// belongs to the round and place where a detective would get it, and no player receives what they have not earned.
// Real cases go through the same checks, so a failure prints case ids, field paths and codes, never authored text.

import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { listCases } from '../lib/cases/registry.ts';
import type { CaseBundle } from '../lib/cases/registry.ts';
import { FLOWS } from '../lib/game-engine/flow.ts';
import { investigateRoom, openLocations } from '../lib/game-engine/room-investigation.ts';
import { projectRoomForPlayer, toScenarioPublic } from '../lib/scenarios/projection.ts';
import { classicScenarios, getRoomScenario, getScenarioById } from '../lib/scenarios/registry.ts';
import { parseScenario } from '../lib/scenarios/schema.ts';
import { analyzeSolvability } from '../lib/scenarios/solvability.ts';
import type { CaseAssets, CaseFile, Id } from '@/types/case';
import type { Character, GamePhase, Room, Scenario } from '@/types/game';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';
import { ACT1, Game } from './support/game.ts';
import { mark, marksIn } from './support/mark.ts';

const isSearch = (phase: GamePhase): boolean => phase === 'INVESTIGATION_1' || phase === 'INVESTIGATION_2';
const cluesOf = (scenario: Scenario) => scenario.locations.flatMap(location => location.clues.map(clue => ({ ...clue, place: location.id })));

/** Every suspect is played by a human, so each of them has a view of their own. */
function table(scenario: Scenario, phaseSequence: GamePhase[]): Room {
  return {
    id: 'room', code: 'ABCDE', scenarioId: scenario.id, status: 'in_progress', currentPhase: phaseSequence[0], round: 1, phaseSequence, hostPlayerId: 'p0',
    players: scenario.characters.map((character, i) => ({
      id: `p${i}`, publicId: `public${i}`, name: `玩家${i}`, isHost: i === 0, assignedCharacterId: character.id, connected: true, joinedAt: 0,
    })),
    characterControl: Object.fromEntries(scenario.characters.map((character, i) => [character.id, { kind: 'human', playerId: `p${i}` }])),
    characterMemories: {}, discoveredClues: {}, publicClues: [], groupChatHistory: [], privateChats: {}, votes: {}, createdAt: 0, updatedAt: 0,
  };
}

/** Plays both flows to the end. `leaks` = what somebody received too early, `seen` = everything anybody received. */
function playOut(file: CaseFile, assets: CaseAssets | null): { leaks: string[]; seen: Set<string> } {
  const scenario = toScenario(mark(file), assets && mark(assets, 'assets'));
  const leaks = new Set<string>();
  const seen = new Set<string>();

  for (const flow of Object.values(FLOWS)) {
    let room = table(scenario, flow);
    const found: Record<string, Set<Id>> = Object.fromEntries(room.players.map(player => [player.id, new Set()]));
    flow.forEach((phase, step) => {
      room = { ...room, currentPhase: phase };
      const lastAct = !flow.slice(step + 1).some(isSearch);
      const actOpen = (sceneId: Id): boolean => lastAct || file.scenes.find(scene => scene.id === sceneId)?.act === 1;

      if (isSearch(phase)) {
        const places = openLocations(room, scenario);
        room.players.forEach((player, i) => {
          for (const turn of [2 * i, 2 * i + 1]) {
            const search = investigateRoom(room, scenario, player.id, places[turn % places.length].id);
            room = search.room;
            for (const { id } of search.result.newlyFound) {
              const paper = ['document', 'photo'].includes(file.evidence.find(item => item.id === id)!.kind);
              for (const finder of paper ? [player.id] : Object.keys(found)) found[finder].add(id);
            }
          }
        });
      }

      for (const player of room.players) {
        const { yourCharacter, reveal, ...shared } = projectRoomForPlayer(room, scenario, player.id)!;
        const revealed = phase === 'REVEAL';
        const mayKnow = (at: string): boolean => {
          const [section, id, field] = at.split('.');
          if (revealed && ['characters', 'statements', 'solution', 'truthReplay'].includes(section)) return true;
          if (section === 'characters') return id === player.assignedCharacterId || ['name', 'title', 'intro'].includes(field) || at.endsWith('.publicRelation');
          if (section === 'statements') return file.statements.find(claim => claim.id === id)!.characterId === player.assignedCharacterId;
          if (section === 'evidence') return found[player.id].has(id);
          if (section === 'scenes') return actOpen(id);
          if (section === 'assets') return id === 'keyart' || at.includes('.neutral.') || (id === 'scenes' && actOpen(field)) || (id === 'evidence' && found[player.id].has(field));
          return ['title', 'subtitle', 'blurb', 'teaser', 'era', 'place', 'publicFacts', 'publicTimeline'].includes(section) || (section === 'victim' && id !== 'id');
        };
        for (const at of marksIn(JSON.stringify({ yourCharacter, reveal, shared }))) {
          seen.add(at);
          if (!mayKnow(at)) leaks.add(`${phase} ${player.assignedCharacterId}: ${at}`);
        }
        if (Boolean(reveal) !== revealed) leaks.add(`${phase}: reveal`);
        const forbidden = JSON.stringify(shared).match(/"(isKiller|privateScript|testimony|lines|secrets|alibi|objectives|privateRelation|significance|availableInRound|truth|murderMethod|motive)":/)
          ?? JSON.stringify({ yourCharacter, reveal }).match(/"(lines|needs|keywords)":/);
        if (forbidden) leaks.add(`${phase}: ${forbidden[1]}`);
      }
    });
  }
  return { leaks: [...leaks], seen };
}

function checkCase(file: CaseFile, assets: CaseAssets | null): void {
  const scenario = toScenario(file, assets);
  const name = (text: string): string => `${file.id}: ${text}`;

  const { problems } = parseScenario(scenario);
  check(name('passes the scenario validation'), problems.length === 0, problems.map(({ at }) => at).join(', '));
  const flaws = analyzeSolvability(scenario);
  check(name('gives the players a chance to solve it'), flaws.every(({ severity }) => severity === 'warning'), flaws.map(({ code }) => code).join(', '));

  const wrong = file.characters.flatMap((person, i) => {
    const expected = {
      id: person.id, isKiller: person.id === file.solution.culpritId, publicInfo: person.intro, secrets: person.secrets, objectives: person.objectives,
      alibi: person.alibi, relationships: person.relationships, personality: person.personality, speakingStyle: person.speakingStyle,
    };
    return Object.entries(expected).filter(([key, value]) => JSON.stringify(scenario.characters[i][key as keyof typeof expected]) !== JSON.stringify(value)).map(([key]) => `${person.id}.${key}`);
  });
  check(name('every suspect keeps role, secrets and public face'), wrong.length === 0, wrong.join(', '));

  const { leaks, seen } = playOut(file, assets);
  check(name('players only get what they may know'), leaks.length === 0, leaks.slice(0, 12).join(' | '));
  const due = [
    ...file.evidence.map(item => `evidence.${item.id}.text`), ...file.characters.map(person => `characters.${person.id}.privateScript`),
    ...file.statements.map(claim => `statements.${claim.id}.text`), ...file.truthReplay.map((_, i) => `truthReplay.${i}.text`), 'solution.methodExplained', 'solution.motiveExplained',
  ];
  const lost = due.filter(at => !seen.has(at));
  check(name('and nothing is lost on the way'), lost.length === 0, lost.join(', '));
}

console.log('Every case in classic mode:');
for (const { file, assets } of listCases()) checkCase(file, assets);

console.log('Details, on the fixture:');
const scenario = toScenario(miniCase, miniAssets);
check('no solvability findings at all', analyzeSolvability(scenario).length === 0);
check('one player up to one per suspect', scenario.playerCount.min === 1 && scenario.playerCount.max === miniCase.characters.length);
const { sprites, scenes, evidence, keyart } = miniAssets;
check('the pictures of the case, of its people, places and clues', scenario.setting.picture === keyart && scenario.characters[0].portrait === sprites.ch_a.neutral
  && scenario.locations.every(place => place.picture === scenes[place.id]) && cluesOf(scenario).every(clue => clue.picture === evidence[clue.id]));
check('and its theme', scenario.theme === miniCase.theme && toScenarioPublic(scenario).theme === miniCase.theme);
check('works without pictures', !/"(portrait|picture)":/.test(JSON.stringify(toScenario(miniCase, null))));
check('only the public timeline is public', scenario.timeline.filter(event => event.isPublicKnowledge).map(event => event.event).join() === miniCase.publicTimeline.map(entry => entry.text).join());
const inActOne = new Game().all(...ACT1).state.unlocked.filter(id => id.startsWith('ev_')).sort();
check('the first round holds what a detective can have in act 1', cluesOf(scenario).filter(clue => clue.availableInRound === 1).map(clue => clue.id).sort().join() === inActOne.join());

/** What a player hears who searches the place in the first round. */
function search(placeId: Id): string {
  try {
    return investigateRoom({ ...table(scenario, FLOWS.standard), currentPhase: 'INVESTIGATION_1' }, scenario, 'p0', placeId).result.locationName;
  } catch (error) {
    return (error as Error).message;
  }
}
check('a place of the second round answers like one that does not exist', search('sc_1') === scenario.locations[0].name && search('sc_4') === '没有这个地方。' && search('sc_9') === search('sc_4'), search('sc_4'));

const person = (id: Id): Character => scenario.characters.find(character => character.id === id)!;
check('the script leaves it to the page, and to the prompt, to say who did it', miniCase.characters.every(({ id, privateScript }) => person(id).privateScript.startsWith(privateScript)) && !scenario.characters.some(({ privateScript }) => /你(不|就)是凶手/.test(privateScript)));
const { open, claimed, admitted } = person('ch_a').testimony!;
check('apart from it stands what is true, what is a lie, and what comes out only after the lie',
  open.includes('盒子六点还在底座上。') && claimed.some(line => line.startsWith('我六点半才到')) && admitted.some(line => line.startsWith('钥匙六点二十借给过乙二。')));
const [reader] = table(scenario, FLOWS.standard).players;
const { lines, ...script } = person(reader.assignedCharacterId!);
check('and its player reads all of it, but for what an NPC would say', lines!.length > 0
  && JSON.stringify(projectRoomForPlayer(table(scenario, FLOWS.standard), scenario, reader.id)!.yourCharacter) === JSON.stringify(script));
const prepared = (id: Id): string => person(id).lines!.map(({ text, availableInRound, needs }) => [text, availableInRound, ...needs].join(' ')).join('|');
check('an NPC has the lines that nobody has to force out of anybody, from when they can be had', prepared('ch_a') === '我六点半才到，之前不在这里。 1|盒子六点还在底座上。 1'
  && prepared('ch_b') === '我从没进过仓库。 1|仓库的钥匙一直在甲一那里。 1|六点四十我在大厅看钟，走得好好的。 2 ev_07' && prepared('ch_c') === '我听见走廊有人跑过去。 1|我以前不认识他们俩。 1|底座背面的标签是我贴的。 1 ev_01', ['ch_a', 'ch_b', 'ch_c'].map(prepared).join(' || '));
check('and hears a question by the words of its topic', person('ch_b').lines![0].keywords.includes('仓库') && person('ch_b').lines![1].keywords.includes('钥匙'));

// Evidence can come from anywhere, not only from things to look at.
const other = structuredClone(miniCase);
const hotspot = (id: Id) => other.scenes.flatMap(scene => scene.hotspots).find(entry => entry.id === id)!;
for (const id of ['hs_101', 'hs_102', 'hs_201', 'hs_401']) delete hotspot(id).gives;
other.prologue.gives = { evidence: ['ev_01'] };
other.topics.find(topic => topic.id === 'tp_06')!.gives = { evidence: ['ev_02'], statements: ['st_06'] };
other.interlude!.gives = { evidence: ['ev_03'] };
other.contradictions.find(item => item.id === 'ct_04')!.gives = { evidence: ['ev_08'] };
const finds = Object.fromEntries(cluesOf(toScenario(other, null)).map(clue => [clue.id, `${clue.place} ${clue.availableInRound}`]));
check('a gift lies where its giver is met, from the act on in which it can be had', finds.ev_01 === 'sc_1 1' && finds.ev_02 === 'sc_2 1' && finds.ev_03 === 'sc_1 2' && finds.ev_08 === 'sc_1 2', JSON.stringify(finds));
check('what depends on a later find comes later as well', finds.ev_04 === 'sc_2 2', JSON.stringify(finds));
check('a place without evidence is not offered', !toScenario(other, null).locations.some(location => location.id === 'sc_4'));

console.log('The list of scenarios:');
const bundle = (file: CaseFile): CaseBundle => ({ file, assets: null, rects: {}, voices: null });
check('full cases only, tutorials are left out', classicScenarios([miniCase, { ...miniCase, id: 'full-case', theme: 'storm' as const }].map(bundle)).map(({ id }) => id).join() === 'full-case');
const full = listCases().filter(({ file }) => file.theme !== 'tutorial').map(({ file }) => file.id);
check('each of them is found by its id', full.length > 0 && full.every(id => getScenarioById(id)?.id === id), full.join());
check('and nothing else is', !getScenarioById(miniCase.id) && !getScenarioById('nowhere') && !getScenarioById(''));

console.log('The scenario of a room:');
const real = getScenarioById(full[0])!;
const [playing, imported] = [table(real, FLOWS.standard), { ...table(scenario, FLOWS.standard), customScenario: scenario }];
check('the case, or what the host has brought along', getRoomScenario(playing) === real && getRoomScenario(imported) === scenario);
const lobby: Partial<Room> = { status: 'lobby', currentPhase: 'LOBBY', characterControl: {} };
check('before the start there is no cast yet', getRoomScenario({ ...playing, ...lobby }) === real && getRoomScenario({ ...imported, ...lobby }) === scenario);
const [first, ...others] = Object.entries(playing.characterControl);
const casts: [Id, Room['characterControl'][Id]][][] = [others, [['ch_x', first[1]], ...others], [['ch_x', first[1]], first, ...others], []];
check('a case with another cast than the game began with counts as gone', casts.every(cast => getRoomScenario({ ...playing, characterControl: Object.fromEntries(cast) }) === undefined));
check('so does a case that is gone', [playing, { ...playing, ...lobby }].every(room => getRoomScenario({ ...room, scenarioId: 'nowhere' }) === undefined));

finish();
