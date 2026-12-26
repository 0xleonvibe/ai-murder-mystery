// How far a search reaches: every round has its clues, but the last search of a flow leaves nothing behind.

import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { FLOWS } from '../lib/game-engine/flow.ts';
import { investigateRoom } from '../lib/game-engine/room-investigation.ts';
import type { Refusal } from '../lib/room/errors.ts';
import type { GamePhase, Room } from '@/types/game';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';

/** The hall has two clues for the first round, ev_01 and ev_02, and one for the second, ev_07. The attic, sc_4, has ev_08 for the second. */
const scenario = toScenario(miniCase, miniAssets);

const roomIn = (phaseSequence: GamePhase[], currentPhase: GamePhase): Room => ({
  id: 'room', code: 'ABCDE', scenarioId: scenario.id, status: 'in_progress', currentPhase, round: 1, phaseSequence, hostPlayerId: 'p1',
  players: [{ id: 'p1', publicId: 'P1', name: '玩家', isHost: true, connected: true, joinedAt: 1 }], characterControl: {}, characterMemories: {},
  discoveredClues: {}, publicClues: [], groupChatHistory: [], privateChats: {}, votes: {}, createdAt: 0, updatedAt: 0,
});
/** The clues, or the code and the words of the refusal. */
function search(phaseSequence: GamePhase[], phase: GamePhase, placeId = 'sc_1'): string {
  try {
    return investigateRoom(roomIn(phaseSequence, phase), scenario, 'p1', placeId).result.newlyFound.map(({ id }) => id).join();
  } catch (cause) {
    const { code, error } = (cause as Refusal).problem;
    return `${code} ${error}`;
  }
}

console.log('Two searches (standard):');
check('the first one finds what belongs to round 1, and nothing of round 2', search(FLOWS.standard, 'INVESTIGATION_1') === 'ev_01,ev_02', search(FLOWS.standard, 'INVESTIGATION_1'));
check('the second one finds everything', search(FLOWS.standard, 'INVESTIGATION_2') === 'ev_01,ev_02,ev_07', search(FLOWS.standard, 'INVESTIGATION_2'));
check('a place with nothing but later clues opens with them', search(FLOWS.standard, 'INVESTIGATION_1', 'sc_4') === 'not_available 没有这个地方。' && search(FLOWS.standard, 'INVESTIGATION_2', 'sc_4') === 'ev_08');
check('until then it answers like a place that does not exist', search(FLOWS.standard, 'INVESTIGATION_1', 'sc_4') === search(FLOWS.standard, 'INVESTIGATION_1', 'nowhere'));

console.log('A single search (quick):');
check('it finds everything at once, or the case could not be solved', search(FLOWS.quick, 'INVESTIGATION_1') === 'ev_01,ev_02,ev_07' && search(FLOWS.quick, 'INVESTIGATION_1', 'sc_4') === 'ev_08');

console.log('Not a search at all:');
const others = FLOWS.standard.filter(phase => !['LOBBY', 'INVESTIGATION_1', 'INVESTIGATION_2', 'REVEAL'].includes(phase));
check('in every other phase the same answer, for every place', new Set(others.flatMap(phase => ['sc_1', 'sc_4', 'nowhere'].map(place => search(FLOWS.standard, phase, place)))).size === 1
  && search(FLOWS.standard, 'DISCUSSION_1') === 'wrong_stage 现在不是搜证的时候，先和大家讨论吧。', search(FLOWS.standard, 'DISCUSSION_1'));

finish();
