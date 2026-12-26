// The way through a compiled case of a player who never errs, worked out from its solution. Holds ids only.

import type { CaseAction, CaseFile, CaseStage, Id } from '../../types/case.ts';

import { hasIn } from '../../lib/case-engine/index.ts';
import { isAvailable } from '../../lib/case-engine/rules.ts';
import { Game, ask, confront, inspect, meet, visit } from '../../tests/support/game.ts';

export interface Step {
  /** The stage the room is in before this action. */
  stage: CaseStage;
  action: CaseAction;
}

/** From the lobby to the epilogue. */
export function route(file: CaseFile): Step[] {
  const game = new Game(file), steps: Step[] = [];
  game.checkInput = false;
  for (let action = nextAction(file, game); action; action = nextAction(file, game)) {
    steps.push({ stage: game.state.stage, action });
    game.do(action);
  }
  return steps;
}

function nextAction(file: CaseFile, game: Game): CaseAction | undefined {
  const { stage, showdownRound } = game.state;
  switch (stage) {
    case 'briefing': return { type: 'begin' };
    case 'prologue':
    case 'interlude': return { type: 'advance', from: stage };
    case 'act1':
    case 'act2': return nextFind(file, game) ?? { type: 'advance', from: stage };
    case 'accusation': return { type: 'accuse', culpritId: file.solution.culpritId, methodId: right(file.solution.methods), motiveId: right(file.solution.motives) };
    case 'showdown': {
      const { id, cardIds } = file.showdown.rounds[showdownRound];
      return { type: 'refute', roundId: id, cardId: cardIds.find(hasIn(game.state)) as Id };
    }
    case 'epilogue': return undefined;
  }
}

export const right = (options: { id: string; correct: boolean }[]): string => options.find(option => option.correct)!.id;

/** What there is still to find in this act. undefined = nothing is left but to go on. */
function nextFind(file: CaseFile, game: Game): CaseAction | undefined {
  const view = game.view(null);
  const has = hasIn(game.state);
  for (const scene of view.scenes) {
    if (!scene.locked && !scene.visited) return visit(scene.id);
    const spot = scene.hotspots.find(entry => !entry.done);
    if (spot) return inspect(spot.id);
  }
  for (const item of view.evidence) {
    const point = item.points.find(entry => !entry.text);
    if (point) return { type: 'examine', pointId: point.id };
  }
  for (const person of view.suspects) {
    if (!person.met) return meet(person.id);
    const topic = person.topics.find(entry => !entry.done);
    if (topic) return ask(topic.id);
  }
  const lie = file.contradictions.find(item => !has(item.id) && has(item.statementId) && item.cardIds.some(has) && isAvailable(item, has, view.act));
  if (lie) return confront(lie.characterId, lie.statementId, lie.cardIds.find(has) as Id);
  for (const { id, status } of view.deductions) {
    const question = file.deductions.find(entry => entry.id === id);
    const proof = status === 'open' && question?.proofs.find(cards => cards.every(has));
    if (proof) return { type: 'link', deductionId: id, cardIds: proof };
    if (status === 'linked' && question) return { type: 'conclude', deductionId: id, optionId: right(question.options) };
  }
  return undefined;
}
