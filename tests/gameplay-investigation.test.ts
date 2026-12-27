// How far a search reaches: every round has its clues, but the last search of a flow leaves nothing behind.

import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { FLOWS } from '../lib/game-engine/flow.ts';
import { investigateRoom, unfinishedPlaces } from '../lib/game-engine/room-investigation.ts';
import type { GamePhase, Room } from '@/types/game';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish, refusalOf } from './support/check.ts';

/**
 * The hall has two clues for the first round, ev_01 and ev_02, and one for the second, ev_07. The attic, sc_4, has ev_08 for
 * the second. ev_04, in the workshop, needs ev_03 first. Every place shows something besides, which lies there as sight_….
 */
const scenario = toScenario(miniCase, miniAssets);
/** What is there for everybody to see comes first. */
const HALL = 'sight_sc_1_1', ATTIC = 'sight_sc_4_2';

const roomIn = (phaseSequence: GamePhase[], currentPhase: GamePhase): Room => ({
  id: 'room', code: 'ABCDE', scenarioId: scenario.id, status: 'in_progress', currentPhase, round: 1, phaseSequence, hostPlayerId: 'p1',
  players: [{ id: 'p1', publicId: 'P1', name: '玩家', isHost: true, connected: true, joinedAt: 1 }], characterControl: {}, characterMemories: {},
  discoveredClues: {}, publicClues: [], groupChatHistory: [], privateChats: {}, votes: {}, createdAt: 0, updatedAt: 0,
});
/** The clues, or the code and the words of the refusal. */
function search(phaseSequence: GamePhase[], phase: GamePhase, placeId = 'sc_1'): string {
  let found = '';
  return refusalOf(() => { found = investigateRoom(roomIn(phaseSequence, phase), scenario, 'p1', placeId).result.newlyFound.map(({ id }) => id).join(); }) || found;
}

console.log('Two searches (standard):');
check('the first one finds what belongs to round 1, and nothing of round 2', search(FLOWS.standard, 'INVESTIGATION_1') === `${HALL},ev_01,ev_02`, search(FLOWS.standard, 'INVESTIGATION_1'));
check('the second one finds everything', search(FLOWS.standard, 'INVESTIGATION_2') === `${HALL},ev_01,ev_02,ev_07`, search(FLOWS.standard, 'INVESTIGATION_2'));
check('a place with nothing but later clues opens with them', search(FLOWS.standard, 'INVESTIGATION_1', 'sc_4') === 'not_available 没有这个地方。' && search(FLOWS.standard, 'INVESTIGATION_2', 'sc_4') === `${ATTIC},ev_08`);
check('until then it answers like a place that does not exist', search(FLOWS.standard, 'INVESTIGATION_1', 'sc_4') === search(FLOWS.standard, 'INVESTIGATION_1', 'nowhere'));

console.log('A single search (quick):');
check('it finds everything at once, or the case could not be solved', search(FLOWS.quick, 'INVESTIGATION_1') === `${HALL},ev_01,ev_02,ev_07` && search(FLOWS.quick, 'INVESTIGATION_1', 'sc_4') === `${ATTIC},ev_08`);

console.log('One clue leads to another:');
{
  /** Two searches of the workshop, with these clues on the table or in the notebook before. */
  const twice = (change: Partial<Room> = {}): string => {
    const first = investigateRoom({ ...roomIn(FLOWS.standard, 'INVESTIGATION_1'), ...change }, scenario, 'p1', 'sc_2');
    return [first, investigateRoom(first.room, scenario, 'p1', 'sc_2')].map(({ result }) => result.newlyFound.map(({ id }) => id).join()).join(' | ');
  };
  const [shoes] = scenario.locations[1].clues.filter(({ id }) => id === 'ev_03');
  check('it is there once the player knows of the first one', twice() === 'sight_sc_2_1,ev_03 | ev_04', twice());
  check('at once if that lies on the table, or in the own notebook', twice({ publicClues: [shoes] }) === 'sight_sc_2_1,ev_04 | ' && twice({ discoveredClues: { p1: [shoes] } }) === 'sight_sc_2_1,ev_04 | ', twice({ publicClues: [shoes] }));
  check('what others have in their pockets does not count', twice({ discoveredClues: { p2: [shoes] } }) === twice());
  const both = { ...scenario, locations: scenario.locations.map(place => ({ ...place, clues: place.clues.map(clue => (clue.id === 'ev_04' ? { ...clue, prerequisite: ['ev_03', 'ev_01'] } : clue)) })) };
  const after = (publicClues: string[]): string => investigateRoom({ ...roomIn(FLOWS.standard, 'INVESTIGATION_1'), publicClues: scenario.locations.flatMap(({ clues }) => clues).filter(({ id }) => publicClues.includes(id)) }, both, 'p1', 'sc_2')
    .result.newlyFound.map(({ id }) => id).join();
  check('where several are needed, all of them are', !after(['ev_03']).includes('ev_04') && !after(['ev_01']).includes('ev_04') && after(['ev_01', 'ev_03']).includes('ev_04'), after(['ev_01', 'ev_03']));
}

console.log('What the map tells of a place that they have been to:');
{
  const after = (phase: GamePhase, change: Partial<Room>, ...places: string[]): string => {
    const start = { ...roomIn(FLOWS.standard, 'INVESTIGATION_1'), ...change };
    const room = places.reduce((before, id) => investigateRoom({ ...before, searches: {} }, scenario, 'p1', id).room, start);
    return unfinishedPlaces({ ...room, currentPhase: phase }, scenario, 'p1').join();
  };
  check('nothing after a search that has found all there was', after('INVESTIGATION_1', {}, 'sc_1') === '');
  check('that there is more, when the next round has brought something', after('INVESTIGATION_2', {}, 'sc_1') === 'sc_1', after('INVESTIGATION_2', {}, 'sc_1'));
  check('or when they have found what leads to it', after('INVESTIGATION_1', {}, 'sc_2') === 'sc_2' && after('INVESTIGATION_1', {}, 'sc_2', 'sc_2') === '', after('INVESTIGATION_1', {}, 'sc_2'));
  check('and nothing of places that they know nothing of', after('INVESTIGATION_2', {}) === '');
  const [guestBook] = scenario.locations[0].clues.filter(({ id }) => id === 'ev_02');
  check('nor what others have in their pockets', after('INVESTIGATION_2', { discoveredClues: { p2: [guestBook] } }) === '');
  check('nor anything while nobody searches', after('DISCUSSION_2', {}, 'sc_1') === '');
}

console.log('Not a search at all:');
const others = FLOWS.standard.filter(phase => !['LOBBY', 'INVESTIGATION_1', 'INVESTIGATION_2', 'REVEAL'].includes(phase));
check('in every other phase the same answer, for every place', new Set(others.flatMap(phase => ['sc_1', 'sc_4', 'nowhere'].map(place => search(FLOWS.standard, phase, place)))).size === 1
  && search(FLOWS.standard, 'DISCUSSION_1') === 'wrong_stage 现在不是搜证的时候，先和大家讨论吧。', search(FLOWS.standard, 'DISCUSSION_1'));

finish();
