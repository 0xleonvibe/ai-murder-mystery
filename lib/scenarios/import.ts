// A host may bring a scenario along. It has to be complete, and the others must have a chance to solve it.

import type { Scenario } from '@/types/game';

import { Refusal } from '../room/errors.ts';
import { parseScenario } from './schema.ts';
import { analyzeSolvability } from './solvability.ts';

/** They are shown one after the other in a line below the form. */
const LISTED = 5;

export function importScenario(data: unknown): Scenario {
  const { scenario, problems } = parseScenario(data);
  if (!scenario) throw toCorrect('invalid_scenario', problems);
  const flaws = analyzeSolvability(scenario).filter(({ severity }) => severity === 'error');
  if (flaws.length) throw toCorrect('unsolvable', flaws);
  return scenario;
}

function toCorrect(code: 'invalid_scenario' | 'unsolvable', problems: { message: string }[]): Refusal {
  const more = problems.length > LISTED ? `，先看前 ${LISTED} 处` : '';
  return new Refusal(code, `这个剧本有 ${problems.length} 处要改${more}`, problems.slice(0, LISTED).map(({ message }) => ({ message })));
}
