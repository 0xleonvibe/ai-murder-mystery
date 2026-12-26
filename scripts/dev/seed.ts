// Puts a room at a chosen moment, so that a screen can be opened without playing up to it.
//
//   node scripts/dev/seed.ts w3 <moment> [out.json]                       detective mode: lobby, act1, showdown …
//   node scripts/dev/seed.ts w3 classic-<phase>                           classic mode: classic-lobby, classic-voting …
//   node scripts/dev/seed.ts w3 <moment> [out.json] --case storm-mansion  a real case, with real amounts and lengths
//
// Needs `node scripts/dev/serve.mjs w3` running, for a real case `serve.mjs w3 MM_WORDLESS=1`: everybody works on the
// screens, not everybody may know the story. Prints the address and writes the session (default
// .asset-runs/dev/w3-<moment>.json), which browser.mjs or Playwright's `storageState` opens as the host of the room.

import fs from 'node:fs';
import path from 'node:path';

import type { CaseAction, CaseAssets, CaseFile, CaseStage, Id } from '../../types/case.ts';

import { toScenario } from '../../lib/case-engine/classic-adapter.ts';
import { wordless } from '../../lib/cases/wordless.ts';
import { FLOWS } from '../../lib/game-engine/flow.ts';
import { miniAssets, miniCase } from '../../tests/fixtures/mini-case.ts';
import { ACT1, ACT2, Game, RIGHT, WIN, ask, confront, inspect, meet, start, visit } from '../../tests/support/game.ts';
import { RemoteRoom, caseFile, isWordless } from './room.ts';
import { right, route } from './route.ts';
import { isSlot } from './slots.mjs';

const miss = (roundId: string, ...cards: string[]): CaseAction[] => cards.map(cardId => ({ type: 'refute', roundId, cardId }));
const accused = [...ACT1, ...ACT2, RIGHT];
const wrong: CaseAction[] = [...ACT1, ...ACT2, { type: 'accuse', culpritId: 'ch_a', methodId: 'a', motiveId: 'b' }];

const DEVELOPMENT_CASE: Record<string, CaseAction[]> = {
  lobby: [],
  prologue: [{ type: 'begin' }],
  act1: start,
  /** Two rooms searched, everybody greeted, a few statements taken down, nothing proven yet. */
  busy: [...start, visit('sc_1'), inspect('hs_101'), inspect('hs_102'), visit('sc_2'), inspect('hs_201'), meet('ch_a'), meet('ch_b'), ask('tp_01'), ask('tp_02'), ask('tp_04')],
  /** No credibility left: accusing is blocked until something new turns up. */
  broke: [...start, visit('sc_1'), inspect('hs_101'), inspect('hs_102'), visit('sc_2'), inspect('hs_201'), meet('ch_a'), ask('tp_01'), ask('tp_02'),
    confront('ch_a', 'st_01', 'ev_01'), confront('ch_a', 'st_01', 'ev_03'), confront('ch_a', 'st_02', 'ev_01'), confront('ch_a', 'st_02', 'ev_02'), confront('ch_a', 'st_02', 'ev_03')],
  act1done: ACT1,
  interlude: [...ACT1, ACT2[0]],
  act2: [...ACT1, ...ACT2.slice(0, 2)],
  act2done: [...ACT1, ...ACT2.slice(0, -1)],
  accusation: [...ACT1, ...ACT2],
  showdown: accused,
  lastlife: [...accused, ...miss('sd_1', 'ev_01', 'ev_02')],
  perfect: [...ACT1, ...ACT2, ...WIN],
  wrong,
  cold: [...accused, ...miss('sd_1', 'ev_01', 'ev_02', 'ev_03')],
  revealed: [...wrong, { type: 'reveal' }],
};

/** The same moments in a real case. One without a second act has fewer of them. */
function momentsOf(file: CaseFile): Record<string, CaseAction[]> {
  const steps = route(file), actions = steps.map(step => step.action);
  const first = (stage: CaseStage) => actions.slice(0, Math.max(0, steps.findIndex(step => step.stage === stage)));
  /** The last thing done in a stage is to leave it. */
  const last = (stage: CaseStage) => actions.slice(0, Math.max(0, steps.findLastIndex(step => step.stage === stage)));
  const held = (played: CaseAction[]) => new Game(file).all(...played).view(null);
  const cardsIn = ({ evidence, statements, facts }: ReturnType<typeof held>): Id[] => [...evidence, ...statements, ...facts].map(card => card.id);

  const act1 = first('act1'), act1done = last('act1'), accusation = first('accusation'), showdown = first('showdown');
  const { characters, contradictions, solution } = file, [round] = file.showdown.rounds;
  const useless = cardsIn(held(showdown)).filter(id => !round.cardIds.includes(id));
  const table = held(act1done), honest = table.statements.find(({ id }) => !contradictions.some(item => item.statementId === id))!;
  const innocent = characters.find(({ id }) => id !== solution.culpritId)!.id;
  const wrongly: CaseAction[] = [...accusation, { type: 'accuse', culpritId: innocent, methodId: right(solution.methods), motiveId: right(solution.motives) }];
  const moments = {
    prologue: first('prologue'), act1, busy: actions.slice(0, Math.round(act1.length + (act1done.length - act1.length) * 0.4)),
    broke: [...act1done, ...cardsIn(table).filter(id => id !== honest.id).slice(0, table.credibility).map(id => confront(honest.characterId!, honest.id, id))],
    act1done, interlude: first('interlude'), act2: first('act2'), act2done: last('act2'), accusation, showdown,
    lastlife: [...showdown, ...miss(round.id, ...useless.slice(0, 2))], cold: [...showdown, ...miss(round.id, ...useless.slice(0, 3))],
    perfect: actions, wrong: wrongly, revealed: [...wrongly, { type: 'reveal' } as const],
  };
  return { lobby: [], ...Object.fromEntries(Object.entries(moments).filter(([, played]) => played.length)) };
}

const PHASES = Object.fromEntries(FLOWS.standard.map(phase => [`classic-${phase.toLowerCase()}`, phase]));

const args = process.argv.slice(2), at = args.indexOf('--case');
const caseId = at < 0 ? miniCase.id : args.splice(at, 2)[1];
const [slot, moment, out] = args;
const isReal = caseId !== miniCase.id;
const original = caseFile(caseId);
const file = isReal ? wordless(original) : original;
const moments = isReal ? momentsOf(file) : DEVELOPMENT_CASE;
if (!isSlot(slot) || !moments[moment] && !PHASES[moment]) {
  console.error(`usage: seed.ts wN <moment> [out.json] [--case <caseId>]\nmoments: ${[...Object.keys(moments), ...Object.keys(PHASES)].join(', ')}`);
  process.exit(2);
}
if (isReal && !await isWordless(slot, original)) {
  console.error(`${slot} shows the real words. Start it with: node scripts/dev/serve.mjs ${slot} MM_WORDLESS=1`);
  process.exit(1);
}

async function seed(): Promise<RemoteRoom> {
  if (PHASES[moment]) {
    const pictures = (): CaseAssets => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../data/assets', `${caseId}.json`), 'utf8'));
    const room = await RemoteRoom.openClassic(slot, toScenario(file, isReal ? pictures() : miniAssets));
    await room.playClassic(PHASES[moment]);
    return room;
  }
  const room = await RemoteRoom.open(slot, caseId);
  await room.play(...moments[moment]);
  return room;
}
const room = await seed();

const target = path.resolve(out ?? path.join(import.meta.dirname, '../../.asset-runs/dev', `${slot}-${isReal ? `${caseId}-` : ''}${moment}.json`));
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, JSON.stringify(room.session()));
console.log(`${room.url}\n${target}`);
