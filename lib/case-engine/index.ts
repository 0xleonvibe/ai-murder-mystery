// Public surface of the detective-mode engine. Server code imports from here; client code must not import it at all.

export { indexCase, isCard } from './rules.ts';
export type { CaseIndex } from './rules.ts';
export { actOf, createCaseState, gateProgress, hasIn, holds, isInvestigating, pushLog } from './state.ts';
export { applyAction, recordFreeTalk } from './reducer.ts';
export type { ActionContext, ActionResult } from './reducer.ts';
export { projectCase, toCaseCard } from './projection.ts';
export type { ProjectionContext } from './projection.ts';
export { matchTopic, normalise } from './matching.ts';
export type { TopicMatch } from './matching.ts';
export { scoreCase } from './scoring.ts';
export { REMARKS } from './assistant-lines.ts';
export { cardTitle, cardView } from './cards.ts';
export { projectAssets } from './assets.ts';
