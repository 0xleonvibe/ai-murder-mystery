// A saved game has to survive changes of its case. Whatever has gone or goes by another id: nothing crashes, nobody gets
// stuck, and the players learn nothing that they have not found out.

import type { CaseAction, CaseFile, CaseState, Id } from '@/types/case';

import { indexCase } from '../lib/case-engine/rules.ts';
import { reconcile } from '../lib/case-engine/reconcile.ts';
import { createCaseState } from '../lib/case-engine/state.ts';
import { miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';
import { ACT1, ACT2, Game, RIGHT, WIN, ask, confront, inspect, meet, seeded, solve, start, visit } from './support/game.ts';

const show = (characterId: Id, cardId: Id): CaseAction => ({ type: 'show', characterId, cardId });
const refute = (roundId: Id, cardId: Id): CaseAction => ({ type: 'refute', roundId, cardId });
const saved = (...actions: CaseAction[]): CaseState => new Game().all(...actions).state;

/** Games in all stages, with mistakes in them. */
const FIRST_STEPS = [...start, visit('sc_1'), inspect('hs_101'), inspect('hs_102'), meet('ch_a'), ask('tp_01'), ask('tp_02'), show('ch_a', 'ev_01'), confront('ch_a', 'st_01', 'ev_01')];
const HALFWAY = [...ACT1, confront('ch_c', 'st_06', 'ev_03'), show('ch_c', 'ev_04')];
const SAVES: Record<string, CaseState> = {
  prologue: saved({ type: 'begin' }),
  'first steps': saved(...FIRST_STEPS, solve('dd_01', ['ev_01', 'st_02'], 'a')[0], solve('dd_01', [], 'a')[1]),
  'act 1': saved(...HALFWAY),
  interlude: saved(...HALFWAY, ACT2[0]),
  'act 2': saved(...HALFWAY, ...ACT2.slice(0, 6)),
  accusation: saved(...HALFWAY, ...ACT2),
  showdown: saved(...HALFWAY, ...ACT2, RIGHT, refute('sd_1', 'ev_01'), refute('sd_1', 'fa_02'), refute('sd_2', 'ev_01')),
  'wrong person': saved(...HALFWAY, ...ACT2, { ...RIGHT, culpritId: 'ch_a' } as CaseAction),
  cold: saved(...HALFWAY, ...ACT2, RIGHT, refute('sd_1', 'ev_01'), refute('sd_1', 'ev_03'), refute('sd_1', 'ev_04')),
  solved: saved(...HALFWAY, ...ACT2, ...WIN),
};

// ───────────────────────── other versions of the case ─────────────────────────

const changed = (change: (file: CaseFile) => void): CaseFile => {
  const file = structuredClone(miniCase);
  change(file);
  return file;
};
const index = indexCase(miniCase);
const KINDS: Record<string, Id[]> = {
  people: [...index.characters.keys()], places: [...index.scenes.keys()], hotspots: [...index.hotspots.keys()], evidence: [...index.evidence.keys()], 'close looks': [...index.points.keys()],
  statements: [...index.statements.keys()], topics: [...index.topics.keys()], contradictions: [...index.contradictions.keys()], questions: [...index.deductions.keys()],
  conclusions: [...index.facts.keys()], 'showdown rounds': miniCase.showdown.rounds.map(({ id }) => id),
};
const ALL = Object.values(KINDS).flat();

const renamed = (ids: Id[]): CaseFile => JSON.parse(ids.reduce((text, id) => text.replaceAll(`"${id}"`, `"${id}9"`), JSON.stringify(miniCase))) as CaseFile;

/** The case without one thing and everything that is about it. */
function without(gone: Id): CaseFile {
  type Item = Record<string, unknown> & { fact?: { id: Id } };
  const isAbout = (item: Item): boolean => ['id', 'characterId', 'statementId', 'cardId', 'speaker'].some(key => item[key] === gone) || item.fact?.id === gone;
  const strip = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.filter(item => item !== gone && !(item && isAbout(item as Item))).map(strip);
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).filter(([key, item]) => key !== gone && item !== gone).map(([key, item]) => [key, strip(item)]));
  };
  const file = strip(miniCase) as CaseFile;
  for (const gate of [file.gates.act1, file.gates.accuse]) if (gate) gate.need = Math.min(gate.need, gate.of.length);
  return file;
}

// ───────────────────────── players ─────────────────────────

function gameOf(file: CaseFile, state: CaseState): Game {
  const game = new Game(file);
  game.checkInput = false;
  game.state = reconcile(file, state);
  return game;
}

/** Everything that is right, in an order in which it can be done. */
function solution(file: CaseFile): CaseAction[] {
  return [
    { type: 'retry' }, ...start, ...file.scenes.flatMap(scene => [visit(scene.id), ...scene.hotspots.map(({ id }) => inspect(id))]), ...file.characters.map(({ id }) => meet(id)),
    ...file.evidence.flatMap(({ examine = [] }) => examine.map(({ id }): CaseAction => ({ type: 'examine', pointId: id }))), ...file.topics.map(({ id }) => ask(id)),
    ...file.contradictions.flatMap(({ characterId, statementId, cardIds }) => cardIds.map(cardId => confront(characterId, statementId, cardId))),
    ...file.reactions.filter(({ gives }) => gives).map(({ characterId, cardId }) => show(characterId, cardId)),
    ...file.deductions.flatMap(({ id, proofs, options }) => proofs.flatMap(cardIds => solve(id, cardIds, options.find(({ correct }) => correct)?.id ?? ''))),
    { type: 'advance', from: 'act1' }, { type: 'advance', from: 'interlude' }, { type: 'advance', from: 'act2' }, { ...RIGHT, culpritId: file.solution.culpritId } as CaseAction,
    ...file.showdown.rounds.flatMap(({ id, cardIds }) => cardIds.map(cardId => refute(id, cardId))),
  ];
}

/** Whether somebody who knows the solution gets to the end from here. */
function canBeWon(file: CaseFile, state: CaseState): boolean {
  const game = gameOf(file, state);
  const steps = solution(file);
  while (!game.state.truthRevealed && steps.filter(step => game.try(step).outcome?.result === 'ok').length) { /* once more */ }
  return game.state.truthRevealed;
}

/** What goes wrong when such a game is opened in this version of the case, and something is done there. */
function trouble(file: CaseFile, state: CaseState, random: () => number): string | undefined {
  try {
    const game = gameOf(file, state);
    // Without the pictures, which are not part of the case and have not been renamed with it.
    const view = JSON.stringify(game.view(null));
    const text = JSON.stringify(file);
    const lost = [...view.matchAll(/"((?:ch|sc|hs|ev|ex|st|tp|ct|dd|fa|sd)_\w+)"/g)].find(([quoted]) => !text.includes(quoted));
    if (lost) return `shows ${lost[1]}`;
    const offered = game.offered();
    const hints: CaseAction[] = [{ type: 'hint' }, ...file.deductions.map(({ id }): CaseAction => ({ type: 'hint', about: id }))];
    for (const action of [...hints, ...Array.from({ length: Math.min(8, offered.length) }, () => offered[Math.floor(random() * offered.length)])]) {
      const { state: next } = game;
      if (game.try(action).outcome) game.view();
      game.state = next;
    }
    return undefined;
  } catch (cause) {
    return `${(cause as Error).name} ${(cause as Error).message}`.slice(0, 120);
  }
}

const random = seeded(7);
/** The same for each of these versions, whichever game is opened. */
const troubles = (versions: { id: Id; file: CaseFile }[]): string[] =>
  versions.flatMap(({ id, file }) => Object.values(SAVES).flatMap(state => trouble(file, state, random) ?? []).map(problem => `${id} ${problem}`));

console.log('A game that fits its case:');
{
  let [turns, changes] = [0, 0];
  for (let seed = 1; seed <= 5; seed += 1) {
    const game = new Game(miniCase, seed);
    game.checkInput = false;
    const taps = seeded(seed * 131);
    game.do({ type: 'begin' });
    for (let i = 0; i < 400; i += 1) {
      const action = game.randomTap(taps);
      if (!action) break;
      game.do(action);
      turns += 1;
      if (turns % 3 === 0 && JSON.stringify(reconcile(miniCase, game.state)) !== JSON.stringify(game.state)) changes += 1;
    }
  }
  check('stays exactly as it is, whatever has been done in it', turns > 1000 && changes === 0, `${changes} changes in ${turns} turns`);
  const names = Object.entries(SAVES).filter(([, state]) => JSON.stringify(reconcile(miniCase, state)) !== JSON.stringify(state)).map(([name]) => name);
  check('in every stage', new Set(Object.values(SAVES).map(({ stage }) => stage)).size === 7 && names.length === 0, names.join());
  check('and so does one that nobody has begun', JSON.stringify(reconcile(miniCase, createCaseState())) === JSON.stringify(createCaseState()));
}

console.log('New ids:');
for (const [kind, ids] of Object.entries({ ...KINDS, everything: ALL })) {
  const file = renamed(ids);
  const problems = Object.entries(SAVES).flatMap(([name, state]) => {
    const problem = trouble(file, state, random) ?? (canBeWon(file, state) ? undefined : 'cannot be won');
    return problem ? [`${name} ${problem}`] : [];
  });
  check(`${kind}: every saved game goes on`, problems.length === 0, problems.join(', '));
}
{
  const problems = troubles(ALL.map(id => ({ id, file: renamed([id]) })));
  check(`any of ${ALL.length} things alone: nothing crashes`, problems.length === 0, problems.slice(0, 5).join(', '));
}

console.log('Things that are gone:');
{
  const cases = ALL.filter(id => id !== miniCase.solution.culpritId).map(id => ({ id, file: without(id) }));
  const problems = troubles(cases);
  check(`any of ${cases.length} things: nothing crashes`, problems.length === 0, problems.slice(0, 5).join(', '));
  // Some things cannot be missed. There a saved game is as lost as a new one.
  const sound = cases.filter(({ file }) => canBeWon(file, createCaseState()));
  const stuck = sound.flatMap(({ id, file }) => ['first steps', 'act 1', 'act 2', 'showdown', 'wrong person'].filter(name => !canBeWon(file, SAVES[name])).map(name => `${id} ${name}`));
  check(`where a new game can be won, a saved one can as well (${sound.length} versions)`, sound.length > 25 && stuck.length === 0, stuck.slice(0, 5).join(', '));
}

console.log('One by one:');
{
  const cards = (game: Game): string => { const { evidence, statements, facts } = game.view(); return [...evidence, ...statements, ...facts].map(({ id }) => id).join(); };
  const finds = cards(gameOf(renamed(['ev_02', 'st_01']), SAVES['first steps']));
  check('a find with a new id is in their hands again, without looking twice', finds === 'ev_01,ev_029,st_02,st_019', finds);
  const stranger = gameOf(renamed(['ch_a']), SAVES['first steps']);
  check('somebody with a new id has to be met again, but what they have said counts', !stranger.view().suspects[0].met && stranger.view().statements.length === 2 && stranger.do(meet('ch_a9')).lines.length > 0);

  const linked = SAVES['first steps'];
  check('a question stays linked', gameOf(miniCase, linked).view().deductions[0].status === 'linked');
  const otherProof = gameOf(changed(file => { file.deductions[0].proofs = [['ev_01', 'st_01']]; }), linked);
  check('unless it takes other cards now', otherProof.view().deductions[0].status === 'open' && otherProof.do(solve('dd_01', ['ev_01', 'st_01'], 'b')[0]).effect === 'linked');
  const isCrossedOut = (file: CaseFile): boolean => gameOf(file, linked).view().deductions[0].options!.some(({ id, wrong }) => id === 'a' && wrong);
  const otherAnswer = changed(file => { for (const option of file.deductions[0].options) option.correct = option.id === 'a'; });
  check('an explanation is crossed out as long as it is wrong', isCrossedOut(miniCase) && !isCrossedOut(otherAnswer));
  const vain = (file: CaseFile): string => gameOf(file, linked).view().suspects[0].tried.map(({ statementId, cardId }) => `${statementId}+${cardId}`).join();
  check('two cards that did not fit may do so now', vain(miniCase) === 'st_01+ev_01' && vain(changed(file => { file.contradictions[0].cardIds = ['ev_01']; })) === '');

  const accusing = { ...linked, tried: [...linked.tried, 'accuse:ch_a'] };
  const isCleared = (file: CaseFile): boolean => reconcile(file, accusing).tried.includes('accuse:ch_a');
  check('who was wrongly accused stays cleared, unless they have done it now', isCleared(miniCase) && !isCleared(changed(file => { file.solution.culpritId = 'ch_a'; })) && !isCleared(renamed(['ch_a'])));
  const broken = saved(...HALFWAY), breaksIn = (file: CaseFile): string => Object.keys(reconcile(file, broken).breaks ?? {}).join();
  check('what a lie was broken with is remembered as long as both exist', breaksIn(miniCase) === 'st_01,st_04,st_07' && breaksIn(renamed(['st_01', 'ev_05'])) === 'st_07', breaksIn(renamed(['st_01', 'ev_05'])));

  const giving = changed(file => { file.reactions[0].gives = { statements: ['st_08'] }; });
  check('a reaction hands out what it gives now', cards(gameOf(giving, linked)).endsWith(',st_08'));
  const shifted = changed(file => { file.reactions.unshift({ characterId: 'ch_c', cardId: 'ev_04', lines: [], gives: { statements: ['st_06'] } }); });
  check('but not one that nobody can have seen', !cards(gameOf(shifted, linked)).includes('st_06'));

  const single = changed(file => { delete file.interlude; delete file.gates.act1; for (const item of [...file.scenes, ...file.scenes.flatMap(({ hotspots }) => hotspots), ...file.topics, ...file.deductions]) if (item.act) item.act = 1; });
  check('without a second act the first one goes on', ['interlude', 'act 2'].every(name => gameOf(single, SAVES[name]).state.stage === 'act1' && canBeWon(single, SAVES[name])));
  const more = changed(file => { file.interlude!.gives = { statements: ['st_03'] }; file.evidence[0].examine![0].gives = undefined; });
  check('a second act that is new hands out what it begins with', cards(gameOf(more, { ...saved(...FIRST_STEPS), stage: 'act2' })).includes('st_03') && !cards(gameOf(more, saved(...FIRST_STEPS))).includes('st_03'));
}

console.log('The showdown:');
{
  const { showdown } = SAVES;
  const at = (file: CaseFile, state = showdown) => { const { stage, showdown: duel } = gameOf(file, state).view(); return `${stage} ${duel ? `${duel.roundId} of ${duel.totalRounds}` : ''}`.trim(); };
  check('goes on where it was', at(miniCase) === 'showdown sd_2 of 2');
  check('with fewer rounds it goes on with the last one', at(changed(file => { file.showdown.rounds.pop(); })) === 'showdown sd_1 of 1');
  const another = changed(file => { file.solution.culpritId = 'ch_c'; });
  check('nobody is told that it is somebody else now', at(another) === 'accusation' && !gameOf(another, showdown).view().showdown);
  check('a round that they have no answer to sends them back to look for it', at(changed(file => { file.showdown.rounds[1].cardIds = ['st_03x']; })) === 'act2');
  check('so does a gate that is further away now, also from the accusation', at(changed(file => { file.gates.accuse = { of: ['st_05', 'ex_99'], need: 2 }; }), SAVES.accusation) === 'act2');
  const { epilogue } = gameOf(without('ch_a'), SAVES['wrong person']).view();
  check('somebody accused who is gone is not named', epilogue?.ending === 'wrong' && epilogue.accusedId === null && !epilogue.wrongLines);
}

finish();
