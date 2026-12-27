// Whether the players of a scenario have something to go by. Expects one whose parts fit together, see schema.ts.

import type { Character, Scenario } from '@/types/game';

import { prerequisitesOf } from '../clues.ts';
import { placeOf } from './schema.ts';

interface SolvabilityIssue {
  /** With a warning the scenario can be played, but whoever wrote it may have forgotten something. */
  severity: 'error' | 'warning';
  code: 'no_clues' | 'prerequisite_unreachable' | 'killer_no_incriminating_clue' | 'character_no_clue_coverage';
  message: string;
}

export function analyzeSolvability(scenario: Scenario): SolvabilityIssue[] {
  const issues: SolvabilityIssue[] = [];
  const report = (severity: SolvabilityIssue['severity'], code: SolvabilityIssue['code'], path: (string | number)[], message: string): void => {
    issues.push({ severity, code, message: `${placeOf(path)}：${message}` });
  };

  const clues = scenario.locations.flatMap((place, i) => place.clues.map((clue, j) => ({ ...clue, path: ['locations', i, 'clues', j] })));
  if (!clues.length) report('error', 'no_clues', ['locations'], '一条线索都没有，破不了案');
  for (const clue of clues) {
    const late = clues.find(({ id, availableInRound }) => prerequisitesOf(clue).includes(id) && availableInRound > clue.availableInRound);
    if (late) report('error', 'prerequisite_unreachable', [...clue.path, 'prerequisite'], `那条线索要到第 ${late.availableInRound} 轮才有，比这一条还晚`);
  }

  const isImplicated = ({ id, name }: Character): boolean => clues.some(({ significance }) => significance.includes(id) || significance.includes(name));
  const isInvolved = ({ id }: Character): boolean => scenario.timeline.some(({ involvedCharacters }) => involvedCharacters.includes(id));
  for (const [i, person] of scenario.characters.entries()) {
    if (isImplicated(person)) continue;
    if (person.isKiller) report('warning', 'killer_no_incriminating_clue', ['characters', i], '是凶手，可是没有哪条线索的 significance 提到，大家也许猜不出来');
    if (![person.id, person.name].includes(scenario.case.victim) && !isInvolved(person)) {
      report('warning', 'character_no_clue_coverage', ['characters', i], '线索的 significance 和时间线里都没有提到，查起来像是多出来的人');
    }
  }
  return issues;
}
