// The walk of a classic game through its phases, how long each of them takes, and who may end it.

import { resolveFlow, FLOWS, FLOW_LABELS, lengthsOf, minutesOf } from '../lib/game-engine/flow.ts';
import { getNextPhase, getPhaseConfig, narrationForPhase, roundForPhase } from '../lib/game-engine/phase-manager.ts';
import { moveOn, phaseDeadlineFor } from '../lib/game-engine/room-engine.ts';
import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import type { Refusal } from '../lib/room/errors.ts';
import type { GamePhase, Room, Scenario } from '@/types/game';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';

function arrEq(a: GamePhase[], b: GamePhase[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

console.log('Flow data-ization (F4-a):');

const HISTORICAL: GamePhase[] = [
  'LOBBY',
  'READING',
  'INTRO',
  'DISCUSSION_1',
  'INVESTIGATION_1',
  'DISCUSSION_2',
  'INVESTIGATION_2',
  'FINAL_DISCUSSION',
  'VOTING',
  'REVEAL',
];

// resolveFlow equals the historical sequence, with and without the explicit id.
check('resolveFlow() equals the historical 10-phase sequence', arrEq(resolveFlow(), HISTORICAL));
check("resolveFlow('standard') equals the historical 10-phase sequence", arrEq(resolveFlow('standard'), HISTORICAL));
check('FLOWS.standard equals the historical sequence', arrEq(FLOWS.standard, HISTORICAL));

// resolveFlow returns a fresh copy — mutating it must not corrupt the shared FLOWS table.
const copy = resolveFlow();
copy.push('LOBBY');
copy[0] = 'REVEAL';
check('resolveFlow() returns a fresh array (mutation does not affect FLOWS.standard)', arrEq(FLOWS.standard, HISTORICAL));
check('two resolveFlow() calls return distinct array instances', resolveFlow() !== resolveFlow());

// getNextPhase walks the standard sequence.
check('getNextPhase LOBBY → READING', getNextPhase('LOBBY') === 'READING');
check('getNextPhase READING → INTRO', getNextPhase('READING') === 'INTRO');
check('getNextPhase INTRO → DISCUSSION_1', getNextPhase('INTRO') === 'DISCUSSION_1');
check('getNextPhase DISCUSSION_1 → INVESTIGATION_1', getNextPhase('DISCUSSION_1') === 'INVESTIGATION_1');
check('getNextPhase INVESTIGATION_1 → DISCUSSION_2', getNextPhase('INVESTIGATION_1') === 'DISCUSSION_2');
check('getNextPhase DISCUSSION_2 → INVESTIGATION_2', getNextPhase('DISCUSSION_2') === 'INVESTIGATION_2');
check('getNextPhase INVESTIGATION_2 → FINAL_DISCUSSION', getNextPhase('INVESTIGATION_2') === 'FINAL_DISCUSSION');
check('getNextPhase FINAL_DISCUSSION → VOTING', getNextPhase('FINAL_DISCUSSION') === 'VOTING');
check('getNextPhase VOTING → REVEAL', getNextPhase('VOTING') === 'REVEAL');
check('getNextPhase REVEAL → null (last phase)', getNextPhase('REVEAL') === null);
check('getNextPhase unknown phase → null', getNextPhase('NOT_A_PHASE' as GamePhase) === null);

// getNextPhase honors a custom sequence argument (proves parametrization).
const custom: GamePhase[] = ['LOBBY', 'VOTING', 'REVEAL'];
check('getNextPhase(LOBBY, custom) → VOTING', getNextPhase('LOBBY', custom) === 'VOTING');
check('getNextPhase(VOTING, custom) → REVEAL', getNextPhase('VOTING', custom) === 'REVEAL');
check('getNextPhase(REVEAL, custom) → null (last in custom)', getNextPhase('REVEAL', custom) === null);
check('getNextPhase(READING, custom) → null (absent from custom)', getNextPhase('READING', custom) === null);

// roundForPhase (KI-032): pins the round-locked phases, passes others through unchanged.
check('roundForPhase DISCUSSION_1 → 1', roundForPhase('DISCUSSION_1', 99) === 1);
check('roundForPhase INVESTIGATION_1 → 1', roundForPhase('INVESTIGATION_1', 99) === 1);
check('roundForPhase DISCUSSION_2 → 2', roundForPhase('DISCUSSION_2', 99) === 2);
check('roundForPhase INVESTIGATION_2 → 2', roundForPhase('INVESTIGATION_2', 99) === 2);
check('roundForPhase FINAL_DISCUSSION → 3', roundForPhase('FINAL_DISCUSSION', 99) === 3);
check('roundForPhase INTRO (non-pinned) passes currentRound through (7)', roundForPhase('INTRO', 7) === 7);
check('roundForPhase LOBBY (non-pinned) passes currentRound through (1)', roundForPhase('LOBBY', 1) === 1);

// ---- F4-b: quick flow preset ----
console.log('\nQuick flow preset (F4-b):');

const QUICK: GamePhase[] = [
  'LOBBY',
  'READING',
  'INTRO',
  'DISCUSSION_1',
  'INVESTIGATION_1',
  'FINAL_DISCUSSION',
  'VOTING',
  'REVEAL',
];

check("resolveFlow('quick') equals the 8-phase quick sequence", arrEq(resolveFlow('quick'), QUICK));
check('FLOWS.quick equals the 8-phase quick sequence', arrEq(FLOWS.quick, QUICK));
check('quick flow drops DISCUSSION_2', !FLOWS.quick.includes('DISCUSSION_2'));
check('quick flow drops INVESTIGATION_2', !FLOWS.quick.includes('INVESTIGATION_2'));

// getNextPhase walks the quick sequence.
check('getNextPhase(DISCUSSION_1, quick) → INVESTIGATION_1', getNextPhase('DISCUSSION_1', QUICK) === 'INVESTIGATION_1');
check('getNextPhase(INVESTIGATION_1, quick) → FINAL_DISCUSSION', getNextPhase('INVESTIGATION_1', QUICK) === 'FINAL_DISCUSSION');
check('getNextPhase(FINAL_DISCUSSION, quick) → VOTING', getNextPhase('FINAL_DISCUSSION', QUICK) === 'VOTING');
check('getNextPhase(VOTING, quick) → REVEAL', getNextPhase('VOTING', QUICK) === 'REVEAL');
check('getNextPhase(REVEAL, quick) → null (last in quick)', getNextPhase('REVEAL', QUICK) === null);
check('getNextPhase(DISCUSSION_2, quick) → null (absent from quick)', getNextPhase('DISCUSSION_2', QUICK) === null);
check('getNextPhase(INVESTIGATION_2, quick) → null (absent from quick)', getNextPhase('INVESTIGATION_2', QUICK) === null);

check('both flows have a name', FLOW_LABELS.standard.title === '标准局' && FLOW_LABELS.quick.title === '快速局');
check('a flow without a search could not be solved, and one without a vote not be ended', Object.values(FLOWS).every(flow =>
  flow.some(phase => getPhaseConfig(phase).allowsInvestigation) && flow[0] === 'LOBBY' && flow.slice(-2).join() === 'VOTING,REVEAL'));

// ---- How long a game takes ----
console.log('\nThe time:');

const timeOf = (estimatedDuration: number, phaseDurations?: Scenario['phaseDurations']) => ({ estimatedDuration, phaseDurations });
check('a standard game takes as long as its story', [60, 75, 90].every(minutes => Math.abs(lengthsOf(timeOf(minutes)).standard - minutes) <= 2), JSON.stringify([60, 75, 90].map(minutes => lengthsOf(timeOf(minutes)).standard)));
check('a quick one between half an hour and forty minutes', [60, 75, 90, 120].every(minutes => Math.abs(lengthsOf(timeOf(minutes)).quick - 35) <= 6), JSON.stringify([60, 75, 90, 120].map(minutes => lengthsOf(timeOf(minutes)).quick)));
check('and never longer than the story', [10, 20].every(minutes => lengthsOf(timeOf(minutes)).quick <= minutes + 2));
check('the players are told what the clock adds up to', Object.entries(FLOWS).every(([flow, phases]) =>
  Object.values(minutesOf(timeOf(75), phases)).reduce((sum, minutes) => sum + minutes, 0) === lengthsOf(timeOf(75))[flow as keyof typeof FLOWS]));
check('every phase between the lobby and the end has its time', Object.values(FLOWS).every(phases => Object.keys(minutesOf(timeOf(75), phases)).join() === phases.slice(1, -1).join()));
check('a scenario may set the times itself', JSON.stringify(minutesOf(timeOf(75, { READING: 5, VOTING: 3 }), FLOWS.quick)) === '{"READING":5,"VOTING":3}');

const NOW = 1_000_000;
const deadline = (currentPhase: GamePhase, { autoAdvance = true, phaseSequence = FLOWS.standard, own = undefined as Scenario['phaseDurations'] } = {}): number | undefined =>
  phaseDeadlineFor({ autoAdvance, currentPhase, phaseSequence } as Room, timeOf(75, own) as Scenario, NOW);
check('the clock runs for as long, in each of the flows', Object.values(FLOWS).every(phaseSequence =>
  phaseSequence.slice(1, -1).every(phase => deadline(phase, { phaseSequence }) === NOW + minutesOf(timeOf(75), phaseSequence)[phase]! * 60_000)));
check('not without the wish of the host, not in the end, and not for a phase without a time', deadline('READING', { autoAdvance: false }) === undefined
  && deadline('REVEAL') === undefined && deadline('INTRO', { own: { READING: 5 } }) === undefined && deadline('READING', { own: { READING: 0 } }) === undefined);

// ---- moveOn: who may end a phase, and when ----
console.log('\nMoving on:');

const scenario = toScenario(miniCase, miniAssets);
const HOST = { id: 'h', publicId: 'H', name: '甲', isHost: true, connected: true, joinedAt: 1, assignedCharacterId: 'ch_a' };
const GUEST = { ...HOST, id: 'g', publicId: 'G', name: '乙', isHost: false, assignedCharacterId: 'ch_b' };
const game = (rest: Partial<Room>): Room => ({
  id: 'room', code: 'ABCDE', scenarioId: scenario.id, status: 'in_progress', currentPhase: 'READING', round: 1, phaseSequence: FLOWS.standard,
  hostPlayerId: 'h', players: [HOST, GUEST], characterMemories: {}, discoveredClues: {}, publicClues: [], groupChatHistory: [], privateChats: {}, votes: {},
  characterControl: { ch_a: { kind: 'human', playerId: 'h' }, ch_b: { kind: 'human', playerId: 'g' }, ch_c: { kind: 'npc' } }, createdAt: 0, updatedAt: 0, ...rest,
});
type Step = Parameters<typeof moveOn>[3];
/** Where the game stands after it, or why nothing has happened. */
function after(room: Room, step: Step = {}, playerId = 'h'): string {
  try {
    const next = moveOn(room, scenario, playerId, step, NOW);
    return `${next.currentPhase} ${next.status}`;
  } catch (cause) {
    const { code, error } = (cause as Refusal).problem;
    return `${code} ${error}`;
  }
}

let walked = game({});
const [heard, rounds]: [string[], number[]] = [[], []];
while (walked.currentPhase !== 'VOTING') {
  walked = moveOn(walked, scenario, 'h', { expectedPhase: walked.currentPhase }, NOW);
  heard.push(...walked.groupChatHistory.slice(heard.length).map(({ role, content }) => `${role} ${content}`));
  rounds.push(walked.round);
}
check('the host leads from one phase to the next, and everybody hears the words for it', heard.join() === FLOWS.standard.slice(2, 9).map(phase => `system ${narrationForPhase(phase, scenario)}`).join() && rounds.join() === '1,1,1,2,2,3,3', rounds.join());
check('nobody else does', after(game({}), {}, 'g') === 'host_only 只有房主可以往下推进。', after(game({}), {}, 'g'));
check('a request that comes too late skips nothing', after(game({ currentPhase: 'INTRO' }), { expectedPhase: 'READING' }) === 'stale_phase 已经进入下一个阶段了。');
check('there is nothing to move on before the start and after the end', after(game({ status: 'lobby', currentPhase: 'LOBBY' })) === 'wrong_stage 这一局还没开始，等房主开局。' && after(game({ status: 'finished', currentPhase: 'REVEAL' })) === 'wrong_stage 这一局已经结束了。');

const voting = (votes: Room['votes'], rest: Partial<Room> = {}): Room => game({ currentPhase: 'VOTING', votes, ...rest });
check('nothing is counted without a single vote', after(voting({})) === 'not_available 还没有人投票，至少要有一票才能揭晓。' && after(voting({}), { force: true }) === after(voting({})));
check('the votes of NPCs do not hide that a player has not voted', after(voting({ 'npc:ch_c': 'ch_b' })) === 'awaiting_votes 还有人没投票。可以再等等，也可以不等他们，直接揭晓。');
check('the host need not wait', after(voting({ 'npc:ch_c': 'ch_b' }), { force: true }) === 'REVEAL finished');
check('nor does anybody wait for a player who is not there', after(voting({ h: 'ch_b' }, { players: [HOST, { ...GUEST, connected: false }] })) === 'REVEAL finished');
check('with all votes in, the truth comes out', after(voting({ h: 'ch_b', g: 'ch_b' })) === 'REVEAL finished');
const tie = moveOn(voting({ h: 'ch_b', g: 'ch_a' }), scenario, 'h', {}, NOW);
check('after a tie everybody votes once more', tie.currentPhase === 'VOTING' && Object.keys(tie.votes).length === 0 && tie.groupChatHistory.at(-1)!.content.includes('再投一次'));
check('but not a third time', after({ ...tie, votes: { h: 'ch_b', g: 'ch_a' } }) === 'REVEAL finished');

const timed = (rest: Partial<Room> = {}): Room => game({ autoAdvance: true, phaseDeadline: NOW, ...rest });
check('when the time is up, any player may say so', after(timed(), { auto: true }, 'g') === 'INTRO in_progress');
check('not a moment before, and not without a clock', [timed({ phaseDeadline: NOW + 1 }), timed({ phaseDeadline: undefined }), timed({ autoAdvance: false })].every(room => after(room, { auto: true }) === 'deadline_not_reached 时间还没到。'));
check('then the clock starts again', moveOn(timed(), scenario, 'g', { auto: true }, NOW).phaseDeadline === NOW + minutesOf(scenario, FLOWS.standard).INTRO! * 60_000);
check('also for the second vote', moveOn(timed({ currentPhase: 'VOTING', votes: { h: 'ch_b', g: 'ch_a' } }), scenario, 'g', { auto: true }, NOW).phaseDeadline === NOW + minutesOf(scenario, FLOWS.standard).VOTING! * 60_000);
check('the clock waits for nobody, not even for the first vote', after(timed({ currentPhase: 'VOTING', votes: { h: 'ch_b' } }), { auto: true }) === 'REVEAL finished' && after(timed({ currentPhase: 'VOTING' }), { auto: true }) === 'REVEAL finished');

finish();
