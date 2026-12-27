// A scenario that hosts may play has to give the players a chance: in both flows every clue can be found, and what is
// missing in the evidence is noticed before the game.

import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { FLOWS } from '../lib/game-engine/flow.ts';
import { getPhaseConfig } from '../lib/game-engine/phase-manager.ts';
import { investigateRoom, openLocations } from '../lib/game-engine/room-investigation.ts';
import { Refusal } from '../lib/room/errors.ts';
import { importScenario } from '../lib/scenarios/import.ts';
import { analyzeSolvability } from '../lib/scenarios/solvability.ts';
import type { GamePhase, Room, Scenario } from '@/types/game';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';

const good = toScenario(miniCase, miniAssets);
const changed = (change: (draft: Scenario) => void): Scenario => {
  const draft = structuredClone(good);
  change(draft);
  return draft;
};
const cluesOf = (scenario: Scenario) => scenario.locations.flatMap(({ clues }) => clues);
const found = (scenario: Scenario): string => analyzeSolvability(scenario).map(({ severity, code, message }) => `${severity} ${code} ${message}`).join('\n');
/** The code and the complaints of the server, or 'taken'. */
const verdict = (scenario: Scenario): string => {
  try {
    importScenario(scenario);
    return 'taken';
  } catch (cause) {
    const { code, issues } = (cause as Refusal).problem;
    return [code, ...(issues ?? []).map(({ message }) => message)].join(' ');
  }
};

/** What one player finds alone who searches every place in every search phase, as often as there is something new. */
function findable(scenario: Scenario, phaseSequence: GamePhase[]): string {
  const player = { id: 'p', publicId: 'P', name: '甲', isHost: true, connected: true, joinedAt: 0 };
  let room = {
    status: 'in_progress', phaseSequence, players: [player], characterControl: {}, characterMemories: {}, discoveredClues: {}, publicClues: [], groupChatHistory: [],
  } as unknown as Room;
  for (const currentPhase of phaseSequence.filter(phase => getPhaseConfig(phase).allowsInvestigation)) {
    room = { ...room, currentPhase };
    for (let known = -1; known < (room.discoveredClues.p?.length ?? 0);) {
      known = room.discoveredClues.p?.length ?? 0;
      for (const { id } of openLocations(room, scenario)) room = investigateRoom({ ...room, searches: {} }, scenario, 'p', id).room;
    }
  }
  return (room.discoveredClues.p ?? []).map(({ id }) => id).sort().join();
}

console.log('Every clue can be found:');
const linked = changed(draft => {
  const [first, second, third] = cluesOf(draft);
  second.prerequisite = first.id;
  third.prerequisite = second.id;
});
for (const [flowId, phases] of Object.entries(FLOWS)) {
  check(`in the ${flowId} flow`, findable(good, phases) === cluesOf(good).map(({ id }) => id).sort().join(), findable(good, phases));
  check(`in the ${flowId} flow, also when one leads to another`, findable(linked, phases) === findable(good, phases), findable(linked, phases));
}

console.log('Findings:');
check('nothing to say about a good scenario', found(good) === '' && verdict(good) === 'taken', found(good));
check('nor when one clue leads to another', found(linked) === '' && verdict(linked) === 'taken', found(linked));
const empty = changed(draft => {
  for (const place of draft.locations) place.clues = [];
  for (const person of draft.characters) Object.assign(person, { lines: undefined, goals: undefined, privateScript: '字'.repeat(100) });
});
check('no clues at all', verdict(empty) === 'unsolvable locations：一条线索都没有，破不了案', verdict(empty));
const late = changed(draft => { cluesOf(draft)[0].prerequisite = cluesOf(draft).find(({ availableInRound }) => availableInRound === 2)!.id; });
check('a clue that depends on one of a later round', verdict(late) === 'unsolvable 第 1 个地点的第 1 条线索的 prerequisite：那条线索要到第 2 轮才有，比这一条还晚', verdict(late));

const spared = changed(draft => { for (const clue of cluesOf(draft)) clue.significance = clue.significance.replaceAll('乙二', '？'); });
check('nothing points to the culprit: a warning, the game can go on', found(spared) === 'warning killer_no_incriminating_clue 第 2 个人物：是凶手，可是没有哪条线索的 significance 提到，大家也许猜不出来' && verdict(spared) === 'taken', found(spared));
const stranger = changed(draft => { draft.characters.push({ ...draft.characters[0], id: 'extra', name: '路人', lines: undefined }); });
check('somebody who has nothing to do with it: another warning', found(stranger) === 'warning character_no_clue_coverage 第 4 个人物：线索的 significance 和时间线里都没有提到，查起来像是多出来的人' && verdict(stranger) === 'taken', found(stranger));
const victim = changed(draft => { draft.characters.push({ ...draft.characters[0], id: 'extra', name: '死者', lines: undefined }); draft.case.victim = '死者'; });
check('unless it is the victim', found(victim) === '', found(victim));

console.log('Never taken, whatever the evidence says:');
for (const [name, change] of Object.entries<(draft: Scenario) => void>({
  'a clue that depends on nothing there is': draft => { cluesOf(draft)[0].prerequisite = 'ghost'; },
  'somebody unknown in the timeline': draft => { draft.timeline[0].involvedCharacters = ['ghost']; },
  'a relation to somebody unknown': draft => { draft.characters[0].relationships[0].characterId = 'ghost'; },
  'two culprits': draft => { draft.characters[0].isKiller = true; },
  'no culprit': draft => { draft.characters[1].isKiller = false; },
})) {
  check(name, verdict(changed(change)).startsWith('invalid_scenario '), verdict(changed(change)));
}

finish();
