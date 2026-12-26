// The scenarios of classic mode: every full case of detective mode, and those that hosts bring along themselves.
// SERVER-ONLY: they hold the solutions. Players get what projection.ts picks from them.

import type { Room, Scenario } from '@/types/game';

import { toScenario } from '../case-engine/classic-adapter.ts';
import { listCases } from '../cases/registry.ts';
import type { CaseBundle } from '../cases/registry.ts';

/** Tutorials teach detective mode, so they are left out. */
export function classicScenarios(cases: CaseBundle[]): Scenario[] {
  return cases.filter(({ file }) => file.theme !== 'tutorial').map(({ file, assets }) => toScenario(file, assets));
}

const scenarios = classicScenarios(listCases());

export function getScenarioById(scenarioId: string): Scenario | undefined {
  return scenarios.find(scenario => scenario.id === scenarioId);
}

/**
 * The scenario a room plays. A room with an imported scenario carries it along, with all its secrets. undefined: the case
 * is gone, or it has other characters than when the game began, and somebody would look for their own in vain.
 */
export function getRoomScenario(room: Room): Scenario | undefined {
  const scenario = room.customScenario ?? getScenarioById(room.scenarioId);
  return scenario && (room.status === 'lobby' || hasCast(room, scenario)) ? scenario : undefined;
}

function hasCast({ characterControl }: Room, { characters }: Scenario): boolean {
  return Object.keys(characterControl).length === characters.length && characters.every(({ id }) => characterControl[id]);
}
