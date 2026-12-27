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
import type { CaseAssets, CaseFile, Id, Statement } from '@/types/case';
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

/** What whoever finds it may keep. */
const canBePocketed = ({ classic, evidence }: CaseFile, id: Id): boolean =>
  (classic ? classic.pocketable.includes(id) : ['document', 'photo'].includes(evidence.find(item => item.id === id)?.kind ?? ''));
/** What an NPC goes by, and which clue would break a claim: nobody ever reads that, not even in the own script. */
const NEVER = /^classic\.roles\.\d+\.(phrases|spares|answers\.\d+\.keywords)/;

/** Plays both flows to the end. `leaks` = what somebody received too early, `seen` = everything anybody received. */
function playOut(file: CaseFile, assets: CaseAssets | null): { leaks: string[]; seen: Set<string> } {
  const scenario = toScenario(mark(file), assets && mark(assets, 'assets'));
  const { finds = [], sights = [], roles = [] } = file.classic ?? {};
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
              for (const finder of canBePocketed(file, id) ? [player.id] : Object.keys(found)) found[finder].add(id);
            }
          }
        });
      }

      for (const player of room.players) {
        const { yourCharacter, reveal, ...shared } = projectRoomForPlayer(room, scenario, player.id)!;
        const revealed = phase === 'REVEAL';
        const mayKnow = (at: string): boolean => {
          const [section, id, field] = at.split('.');
          if (NEVER.test(at)) return false;
          if (revealed && ['characters', 'statements', 'solution', 'truthReplay', 'classic'].includes(section)) return true;
          if (section === 'classic') {
            if (id === 'roles') return roles[Number(field)].characterId === player.assignedCharacterId;
            if (id === 'finds') return found[player.id].has(finds[Number(field)].cardId);
            if (id === 'sights') return found[player.id].has(`sight_${sights[Number(field)].sceneId}_${sights[Number(field)].act}`);
            return id === 'blurb';
          }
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
        const forbidden = JSON.stringify(shared).match(/"(isKiller|privateScript|testimony|introduction|knowledge|goals|secrets|alibi|objectives|privateRelation|significance|availableInRound|prerequisite|truth|murderMethod|motive)":/)
          ?? JSON.stringify({ yourCharacter, reveal, shared }).match(/"(lines|needs|keywords|about|isClaim|brokenBy|after|phrases|spares|cardId)":/);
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
      id: person.id, isKiller: person.id === file.solution.culpritId, secrets: person.secrets, objectives: person.objectives, privateScript: person.privateScript,
      alibi: person.alibi, relationships: person.relationships, personality: person.personality, speakingStyle: person.speakingStyle, knowledge: person.knowledge,
    };
    return Object.entries(expected).filter(([key, value]) => JSON.stringify(scenario.characters[i][key as keyof typeof expected]) !== JSON.stringify(value)).map(([key]) => `${person.id}.${key}`);
  });
  check(name('every suspect keeps role, secrets and public face'), wrong.length === 0, wrong.join(', '));

  const titled = file.characters.flatMap(({ id, title, intro }, i) => {
    const { publicInfo } = scenario.characters[i];
    return intro.endsWith(publicInfo) && [intro.length, intro.length - title.length - 1].includes(publicInfo.length) && !publicInfo.startsWith(`${title}，`) ? [] : [id];
  });
  check(name('nobody is introduced with the title that stands next to the name'), titled.length === 0, titled.join());
  const said = scenario.characters.flatMap(({ lines = [] }) => lines);
  check(name('every claim that can fall has something to say instead'), !file.classic || said.every(({ brokenBy, retreat }) => !brokenBy?.length || retreat), said.filter(({ brokenBy, retreat }) => brokenBy?.length && !retreat).map(({ id }) => id).join());

  const { leaks, seen } = playOut(file, assets);
  check(name('players only get what they may know'), leaks.length === 0, leaks.slice(0, 12).join(' | '));
  const { finds = [], sights = [], roles = [] } = file.classic ?? {};
  const isMoved = (id: Id): boolean => finds.some(({ cardId }) => cardId === id);
  // What a detective gets for the asking is left out where there are answers for this mode. Lies never are.
  const isLeftOut = ({ id, truth }: Statement): boolean => Boolean(file.classic) && truth === 'true' && !said.some(line => line.id === id);
  const due = [
    ...file.evidence.filter(({ id }) => !isMoved(id)).map(item => `evidence.${item.id}.text`), ...file.characters.map(person => `characters.${person.id}.privateScript`),
    ...file.statements.filter(claim => !isLeftOut(claim)).map(claim => `statements.${claim.id}.text`), ...file.truthReplay.map((_, i) => `truthReplay.${i}.text`), 'solution.methodExplained', 'solution.motiveExplained',
    ...(file.classic ? ['classic.blurb'] : []), ...finds.map((_, i) => `classic.finds.${i}.text`), ...sights.map((_, i) => `classic.sights.${i}.text`),
    ...roles.flatMap(({ answers, retreats, goals }, i) => [`introduction`, ...answers.map((_, j) => `answers.${j}.text`), ...retreats.map((_, j) => `retreats.${j}.text`), ...goals.map((_, j) => `goals.${j}.text`)].map(at => `classic.roles.${i}.${at}`)),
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
const isSight = (id: Id): boolean => id.startsWith('sight_');
check('the pictures of the case, of its people, places and clues', scenario.setting.picture === keyart && scenario.characters[0].portrait === sprites.ch_a.neutral
  && scenario.locations.every(place => place.picture === scenes[place.id]) && cluesOf(scenario).every(clue => clue.picture === (isSight(clue.id) ? scenes[clue.place] : evidence[clue.id])));
check('and its theme', scenario.theme === miniCase.theme && toScenarioPublic(scenario).theme === miniCase.theme);
check('works without pictures', !/"(portrait|picture)":/.test(JSON.stringify(toScenario(miniCase, null))));
check('only the public timeline is public', scenario.timeline.filter(event => event.isPublicKnowledge).map(event => event.event).join() === miniCase.publicTimeline.map(entry => entry.text).join());
const inActOne = new Game().all(...ACT1).state.unlocked.filter(id => id.startsWith('ev_')).sort();
const plain = toScenario({ ...miniCase, classic: undefined }, miniAssets);
const early = (of: Scenario): string => cluesOf(of).filter(clue => clue.availableInRound === 1 && !isSight(clue.id)).map(clue => clue.id).sort().join();
check('the first round holds what a detective can have in act 1', early(scenario) === inActOne.join() && early(plain) === inActOne.join(), `${early(scenario)} ${early(plain)}`);

/** What a player hears who searches the place in the first round. */
function search(placeId: Id): string {
  try {
    return investigateRoom({ ...table(scenario, FLOWS.standard), currentPhase: 'INVESTIGATION_1' }, scenario, 'p0', placeId).result.locationName;
  } catch (error) {
    return (error as Error).message;
  }
}
check('a place of the second round answers like one that does not exist', search('sc_1') === scenario.locations[0].name && search('sc_4') === '没有这个地方。' && search('sc_9') === search('sc_4'), search('sc_4'));

const person = (id: Id, of = scenario): Character => of.characters.find(character => character.id === id)!;
check('the script leaves it to the page, and to the prompt, to say who did it', !scenario.characters.some(({ privateScript }) => /你(不|就)是凶手/.test(privateScript)));
/** `st_08 1 after st_01`: from which round on, and what has to happen before. */
const linesOf = (id: Id, of = scenario): string => person(id, of).lines!.map(({ id: line, about, availableInRound, needs, isClaim, brokenBy, after }) => [
  line ?? about, availableInRound, ...needs.map(clue => `needs ${clue}`), isClaim && 'claim', brokenBy && `falls by ${brokenBy.map(ids => ids.join('+')).join(' or ') || 'nothing'}`, after && `after ${after}`,
].filter(Boolean).join(' ')).join(' | ');
const said = {
  ch_a: 'st_01 1 claim falls by ev_02 | st_02 1 | st_08 1 after st_01',
  ch_b: 'st_04 1 claim falls by ev_05 or ev_06 | st_05 1 claim | st_09 2 needs ev_07 claim falls by ev_07',
  ch_c: 'st_03 1 needs ev_01 | st_06 1 claim falls by ev_08 | st_07 1 claim falls by ev_04',
};
/** The last of them says in other words what the lie of a contradiction is. */
const answered = {
  ch_a: 'ch_b 1 | ch_c 1 | victim 1 | event 1 claim falls by ev_02', ch_b: 'ch_a 1 | ch_c 1 | victim 1 | event 1 claim falls by ev_07', ch_c: 'ch_a 1 | ch_b 1 | victim 1 | event 1 claim falls by ev_08',
};
for (const id of ['ch_a', 'ch_b', 'ch_c'] as const) {
  const forced = said[id].replace(' | st_02 1', ''); // which any detective would hear for the asking
  check(`${id} has what was written for this mode, and what a detective would have to work for: when, and what has to come first`, linesOf(id) === `${answered[id]} | event 1 | event 1 | self 1 | ${forced}`, linesOf(id));
  check('without a part for this mode, what a detective would hear has to do', linesOf(id, plain) === said[id] && !person(id, plain).introduction && !person(id, plain).goals, linesOf(id, plain));
}
const concluded = toScenario({ ...miniCase, contradictions: miniCase.contradictions.map(lie => (lie.id === 'ct_03' ? { ...lie, cardIds: ['ev_04', 'fa_02'] } : lie)) }, null);
check('a conclusion that speaks against somebody stands for the evidence that it takes', linesOf('ch_c', concluded).endsWith(' falls by ev_04 or ev_01+ev_05'), linesOf('ch_c', concluded));
const heard = (id: Id): string[] => person('ch_b').lines!.find(line => line.id === id)!.keywords;
check('a question is heard by the words of its topic', heard('st_04').includes('仓库') && heard('st_05').includes('钥匙'));
check('one about the victim also by the name', person('ch_b').lines!.find(({ about }) => about === 'victim')!.keywords.slice(0, 2).join() === `${miniCase.victim.name},死者`);

/** What the player of a character reads, with these clues in the notebook and those on the table. */
const readBy = (id: Id, own: Id[] = [], onTable: Id[] = []) => {
  const room = table(scenario, FLOWS.standard);
  const named = (ids: Id[]) => cluesOf(scenario).filter(clue => ids.includes(clue.id));
  const { id: playerId } = room.players.find(({ assignedCharacterId }) => assignedCharacterId === id)!;
  return projectRoomForPlayer({ ...room, currentPhase: 'DISCUSSION_2', discoveredClues: { [playerId]: named(own) }, publicClues: named(onTable) }, scenario, playerId)!.yourCharacter!;
};
const role = miniCase.classic!.roles[2];
const { testimony, goals } = readBy('ch_c');
check('the script of a player: first words, what they know, and what they can say', testimony.introduction === role.introduction
  && testimony.knowledge.join() === miniCase.characters[2].knowledge.join() && testimony.open.join() === role.answers.filter(({ lie }) => !lie).map(({ text }) => text).join(), JSON.stringify(testimony));
const claimIn = (id: Id): string => miniCase.statements.find(claim => claim.id === id)!.text;
const retreatFrom = (id: Id): string => role.retreats.find(({ contradictionId }) => contradictionId === id)!.text;
check('the version for the others: what falls together, with what to say then', JSON.stringify(testimony.claimed) === JSON.stringify([
  { texts: [role.answers.find(({ lie }) => lie === 'ct_05')!.text, claimIn('st_06')], retreat: retreatFrom('ct_05') }, { texts: [claimIn('st_07')], retreat: retreatFrom('ct_03') },
]), JSON.stringify(testimony.claimed));
const about = miniCase.statements.find(({ id }) => id === 'st_03')!.text;
const laterOf = (...known: Parameters<typeof readBy>): string => JSON.stringify(readBy(...known).testimony.later);
const waits = JSON.stringify([{ text: about, clues: ['空底座'] }]);
check('what is about a clue only stands there once they know of it, with its name', testimony.later.length === 0 && laterOf('ch_c', ['ev_01']) === waits && laterOf('ch_c', [], ['ev_01']) === waits, laterOf('ch_c', ['ev_01']));
const given = JSON.stringify([{ text: miniCase.statements.find(({ id }) => id === 'st_08')!.text, clues: ['签到簿'] }]);
check('and what follows from a lie once it has fallen, with the clue that breaks it', laterOf('ch_a') === '[]' && laterOf('ch_a', [], ['ev_02']) === given, laterOf('ch_a', [], ['ev_02']));
check('the goals with their points, and nothing of how they are told', JSON.stringify(goals) === JSON.stringify(role.goals.map(({ text, points }) => ({ text, points }))), JSON.stringify(goals));

console.log('What was written for this mode:');
const { classic } = miniCase;
check('the words for people who are about to become suspects, and for the host', scenario.description === classic!.blurb && scenario.narrations === classic!.narrations && plain.description === miniCase.blurb && !plain.narrations);
const kept = (of: Scenario): string => cluesOf(of).filter(({ type }) => type === 'private').map(({ id }) => id).sort().join();
const other1 = toScenario({ ...miniCase, classic: { ...classic!, pocketable: ['ev_01'] } }, null);
check('it says what can be pocketed, otherwise that is paper', kept(scenario) === 'ev_02,ev_04,ev_06' && kept(other1) === 'ev_01' && kept(plain) === 'ev_02,ev_04,ev_06', [scenario, other1, plain].map(kept).join(' | '));
const moved = toScenario({ ...miniCase, classic: { ...classic!, finds: [{ cardId: 'ev_03', sceneId: 'sc_4', act: 2, text: '另一段话。' }] } }, null);
const [shoes, photo] = ['ev_03', 'ev_04'].map(id => cluesOf(moved).find(clue => clue.id === id)!);
check('a card can lie somewhere else, in other words', shoes.place === 'sc_4' && shoes.availableInRound === 2 && shoes.content.startsWith('泥脚印：另一段话。'), JSON.stringify(shoes));
check('and what it leads to comes no earlier', photo.availableInRound === 2 && [photo.prerequisite].flat().join() === 'ev_03', JSON.stringify(photo));
const [hall] = scenario.locations;
check('what can be seen at a place is there for everybody', hall.clues[0].id === 'sight_sc_1_1' && hall.clues[0].type === 'public' && hall.clues[0].content === `${hall.name}所见：${classic!.sights[0].text}`);

// Evidence can come from anywhere, not only from things to look at.
const other = structuredClone(miniCase);
delete other.classic;
const hotspot = (id: Id) => other.scenes.flatMap(scene => scene.hotspots).find(entry => entry.id === id)!;
for (const id of ['hs_101', 'hs_102', 'hs_201', 'hs_401']) delete hotspot(id).gives;
other.prologue.gives = { evidence: ['ev_01'] };
other.topics.find(topic => topic.id === 'tp_06')!.gives = { evidence: ['ev_02'], statements: ['st_06'] };
other.interlude!.gives = { evidence: ['ev_03'] };
other.contradictions.find(item => item.id === 'ct_04')!.gives = { evidence: ['ev_08'] };
const lying = Object.fromEntries(cluesOf(toScenario(other, null)).map(clue => [clue.id, `${clue.place} ${clue.availableInRound}`]));
check('a gift lies where its giver is met, from the act on in which it can be had', lying.ev_01 === 'sc_1 1' && lying.ev_02 === 'sc_2 1' && lying.ev_03 === 'sc_1 2' && lying.ev_08 === 'sc_1 2', JSON.stringify(lying));
check('what depends on a later find comes later as well', lying.ev_04 === 'sc_2 2', JSON.stringify(lying));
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
