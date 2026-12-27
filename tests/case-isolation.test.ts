// Hard rule 1: nothing the player has not earned may reach the client. Every text of the fixture is replaced by a
// marker naming its place, random games are played, and every marker in every reply must be one the player may see.

import type { ActionOutcome, CaseAction, CaseFile, CaseState, CaseView, Emotion, Id } from '@/types/case';
import type { Game as Play } from './support/game.ts';

const { hasIn, projectCase, toCaseCard } = await import('../lib/case-engine/index.ts');
const { listCases } = await import('../lib/cases/registry.ts');
const { miniAssets, miniCase, miniRects } = await import('./fixtures/mini-case.ts');
const { check, finish } = await import('./support/check.ts');
const { mark, marksIn } = await import('./support/mark.ts');
const { ACT1, ACT2, Game, WIN, ask, confront, inspect, meet, seeded, start, visit } = await import('./support/game.ts');

const perfect = new Game().all(...ACT1, ...ACT2, ...WIN);
const checkpoint = new Game().all(...ACT1, ...ACT2).state;

console.log('What the client may know:');
const marked = mark(miniCase);
const FOR_EVERYBODY = ['title', 'subtitle', 'era', 'place', 'victim', 'publicFacts', 'publicTimeline'];
const WITH_THE_TRUTH = /^(truthReplay|epilogues|solution\.(method|motive)Explained|showdown\.(confession|rounds\.\w+\.success)|evidence\.\w+\.name$)/;
/** Ids, numbers and yes or no have no marker, so these go by the names of their fields. */
const SOLUTION_FIELDS = /"(truth|culpritId)":/;
const SERVER_FIELDS = /"(correct|proofs|isCulprit|brokenBy|gives|requires|keywords|secret|need|classic|pocketable|spares)":/;

/** Whether the players may see the text that stands at this place of the case. What is not listed here, they never may. */
function isEarned(at: string, { state }: Play, { act }: CaseView): boolean {
  const { stage, tried, truthRevealed } = state, has = hasIn(state);
  const [section, id, field, sub] = at.split('.');
  return FOR_EVERYBODY.includes(section)
    || section === 'assistant' && (['name', 'intro', 'banter'].includes(id) || state.tipsShown.some(key => key === field))
    || section === 'characters' && ['name', 'title', 'intro'].includes(field)
    || section === 'characters' && ['greeting', 'rebuffs'].includes(field) && has(id)
    || section === 'scenes' && (field === 'name' || field === 'lockedHint' || field === 'description' && has(id) || field === 'hotspots' && has(id) && (at.endsWith('.label') || at.endsWith('.notYet')))
    || section === 'evidence' && has(id) && (field !== 'examine' || at.endsWith('.label') || has(sub))
    || section === 'statements' && has(id) && ['text', 'time'].includes(field)
    || section === 'topics' && (['label', 'question'].includes(field) || has(id) && field === 'lines')
    || section === 'reactions' && tried.includes(`show:${id}`)
    || section === 'contradictions' && has(id) && field === 'lines'
    || section === 'deductions' && (field === 'question' || field === 'hints' && Number(sub) < (state.hintLevels[id] ?? 0) || field === 'options' && state.proofs[id] !== undefined && (at.endsWith('.text') || tried.includes(`${id}:${sub}`)) || field === 'fact' && has(id.replace('dd', 'fa')))
    || section === 'prologue' && stage !== 'briefing' || section === 'interlude' && (stage === 'interlude' || act === 2)
    || section === 'solution' && stage === 'accusation' && ['methods', 'motives'].includes(id)
    || section === 'showdown' && stage === 'showdown' && (id === 'intro' || field && sub === 'success' && Number(field.slice(3)) <= state.showdownRound)
    || section === 'showdown' && id === 'rounds' && (field === `sd_${state.showdownRound + 1}` && stage === 'showdown' && ['rebuttal', 'prompt'].includes(sub) || sub === 'prompt' && tried.length > 0 && stage !== 'act1')
    || section === 'endings' && stage === 'epilogue' && id === state.ending
    || section === 'wrongAccusation' && stage === 'epilogue' && state.ending === 'wrong' && id === state.accusation?.culpritId
    || truthRevealed && WITH_THE_TRUTH.test(at);
}

/** What is said in answer to an action, and in no view after that. */
function isSaidOnce(at: string, { state }: Play): boolean {
  const has = hasIn(state), [section, id, field, sub] = at.split('.');
  return section === 'scenes' && field === 'hotspots' && has(sub) && at.endsWith('.text')
    || section === 'deductions' && field === 'options' && at.endsWith('.feedback') && has(id.replace('dd', 'fa'))
    || section === 'showdown' && sub === 'miss' && field === `sd_${state.showdownRound + 1}` && (state.stage === 'showdown' || state.ending === 'cold');
}

const leaks = new Set<string>();
let replies = 0;
/** What an action is answered with: the new view, and its outcome. */
function inspectReply(play: Play, outcome?: ActionOutcome): void {
  replies += 1;
  const { stage, truthRevealed } = play.state, has = hasIn(play.state);
  const leak = (what: string): void => { leaks.add(`${stage}: ${what}`); };
  const view = play.view(), shown = JSON.stringify({ ...view, assets: null }), said = JSON.stringify(outcome ?? {}), reply = shown + said;
  for (const at of marksIn(shown)) if (!isEarned(at, play, view)) leak(at);
  for (const at of marksIn(said)) if (!isEarned(at, play, view) && !isSaidOnce(at, play)) leak(`${at} in an outcome`);
  if (SERVER_FIELDS.test(reply) || !truthRevealed && SOLUTION_FIELDS.test(reply)) leak('forbidden key');
  if (!truthRevealed) for (const [id] of reply.matchAll(/\b(ev|st|fa|ct)_\d+/g)) if (!has(id)) leak(`${id} has not been found`);
  // Exact steps would show which finds matter.
  if (![0, 0.25, 0.5, 0.75, 1].includes(view.progress.gate)) leak(`the way to the gate is ${view.progress.gate}`);
}
for (let seed = 1; seed <= 10; seed += 1) {
  const play = new Game(marked, seed);
  const random = seeded(seed * 104729);
  play.checkInput = false;
  inspectReply(play);
  inspectReply(play, play.do({ type: 'begin' }));
  for (let turns = 0; turns < 400; turns += 1) {
    const action = play.randomTap(random);
    if (!action) break;
    inspectReply(play, play.do(action));
    const questions = play.view().deductions;
    if (turns % 7 === 3) inspectReply(play, play.try({ type: 'hint', ...(random() < 0.6 && questions.length ? { about: questions[Math.floor(random() * questions.length)].id } : {}) }).outcome);
  }
}
check(`nothing unearned in ${replies} replies`, leaks.size === 0, [...leaks].slice(0, 12).join(' | '));

const fresh = new Game().all(...start).view();
check('locked scenes show only their name and hint', JSON.stringify(Object.keys(fresh.scenes.find(scene => scene.id === 'sc_3')!).sort()) === JSON.stringify(['ambience', 'exhausted', 'hotspots', 'id', 'locked', 'lockedHint', 'name', 'notYet', 'visited']));
const entered = new Game(marked).all(...start, visit('sc_1')).view().scenes;
check('what is still closed shows its place and its one sentence', JSON.stringify(entered.map(scene => scene.notYet)) === JSON.stringify([[{ id: 'hs_104', rect: miniRects.hs_104, text: '⟦scenes.sc_1.hotspots.hs_104.notYet⟧' }], [], []]) && !entered[0].exhausted && entered[0].hotspots.length === 3, JSON.stringify(entered));
check('no totals while the case is open', Object.keys(fresh.progress).join() === 'contradictions,gate' && !('total' in fresh.suspects[0]));
check('only earned pictures are listed', Object.keys(fresh.assets!.evidence).length === 0 && !fresh.assets!.interlude && Object.keys(fresh.assets!.endings).length === 0 && !fresh.assets!.scenes.sc_3 && !fresh.assets!.scenes.sc_4);
/** What can be watched again, and whether all pictures for it are there. */
const seenBy = (play: Play): string => {
  const { pastCutscenes, assets } = play.view();
  const isShown = (backdrop: string): boolean => ['keyart', 'interlude', 'black'].includes(backdrop) || Boolean(assets!.scenes[backdrop]);
  return pastCutscenes.map(({ stage, beats }) => `${stage}${beats.every(({ backdrop }) => !backdrop || isShown(backdrop)) ? '' : ' without a picture'}`).join();
};
const reached = (...actions: CaseAction[]): string => seenBy(new Game().all(...actions));
check('a cutscene can be watched again once it is over', reached() === '' && reached({ type: 'begin' }) === '' && reached(...start) === 'prologue' && reached(...ACT1, { type: 'advance', from: 'act1' }) === 'prologue' && reached(...ACT1, ...ACT2) === 'prologue,interlude' && seenBy(perfect) === 'prologue,interlude');
check('what it hands out is not in it', fresh.pastCutscenes.every(scene => Object.keys(scene).every(key => ['stage', 'title', 'beats'].includes(key))));
check('all pictures after the truth', Object.keys(perfect.view().assets!.evidence).length === miniCase.evidence.length);
const card = toCaseCard(marked, miniAssets), onTheCard = JSON.stringify(card);
check('the catalogue card has no secrets', marksIn(onTheCard).every(at => /^(title|subtitle|era|place|blurb|teaser|characters\.\w+\.(name|title))$/.test(at)) && !SOLUTION_FIELDS.test(onTheCard) && !SERVER_FIELDS.test(onTheCard), onTheCard);
check('but a picture of everybody', card.suspects.length === miniCase.characters.length && card.suspects.every(suspect => suspect.portrait));
/** The orders in which forty rooms get the same options. */
function ordersOf(state: CaseState, options: (view: CaseView) => { id: string }[]): Set<string> {
  return new Set(Array.from({ length: 40 }, (_, i) => options(projectCase(miniCase, state, { roomId: `room-${i}`, code: 'X', rev: 1, detectives: [], llm: 'offline', rects: {}, assets: null })).map(({ id }) => id).join('')));
}
const methods = ordersOf(checkpoint, view => view.accusationForm!.methods), motives = ordersOf(checkpoint, view => view.accusationForm!.motives);
check('answer order differs between rooms', methods.size > 3 && motives.size > 3, [...methods, ...motives].join(' '));
const linked = new Game().all(...ACT1.slice(0, 17), { type: 'link', deductionId: 'dd_01', cardIds: ['ev_01', 'st_02'] }).state;
const explanations = ordersOf(linked, view => view.deductions[0].options!);
check('and so does that of the explanations', explanations.size > 3, [...explanations].join(' '));

/** The faces somebody can have between their lines, from an untouched one to that of a person without a lie left. */
function facesOf(file: CaseFile, personId: Id): Emotion[] {
  const game = new Game(file);
  const face = (): Emotion => game.view(null).suspects.find(({ id }) => id === personId)!.mood;
  const lies = file.contradictions.filter(item => item.characterId === personId);
  return [face(), ...lies.map(({ id }) => { game.state.unlocked.push(id); return face(); })];
}
for (const { file } of listCases()) {
  const innocents = new Set(file.characters.filter(({ isCulprit }) => !isCulprit).flatMap(({ id }) => facesOf(file, id)));
  const telling = facesOf(file, file.solution.culpritId).filter(face => !innocents.has(face));
  check(`${file.id}: nobody can be told by their face at rest`, telling.length === 0, telling.join());
}

// Trying out ids must not tell which of them exist: something locked and something invented get the same answer.
const early = new Game().all(...start, visit('sc_1'), meet('ch_a'));
const has = hasIn(early.state);
const locked = (ids: string[]): string[] => ids.filter(id => !has(id));
const cards = locked([...miniCase.evidence, ...miniCase.statements, ...miniCase.deductions.map(item => item.fact)].map(item => item.id));
const topics = miniCase.topics.filter(topic => topic.characterId !== 'ch_a' || topic.requires || topic.act === 2).map(topic => topic.id);
const questions = locked(miniCase.deductions.filter(item => !early.view().deductions.some(shown => shown.id === item.id)).map(item => item.id));
const PROBES: Record<string, [ids: string[], action: (id: string) => CaseAction]> = {
  visit: [miniCase.scenes.filter(scene => scene.act === 2).map(scene => scene.id), visit],
  inspect: [miniCase.scenes.filter(scene => scene.id !== 'sc_1').flatMap(scene => scene.hotspots.map(spot => spot.id)), inspect],
  examine: [miniCase.evidence.flatMap(item => (item.examine ?? []).map(point => point.id)), pointId => ({ type: 'examine', pointId })],
  ask: [topics, ask],
  show: [cards, cardId => ({ type: 'show', characterId: 'ch_a', cardId })],
  confront: [locked(miniCase.statements.map(item => item.id)), statementId => confront('ch_a', statementId, 'ev_01')],
  link: [questions, deductionId => ({ type: 'link', deductionId, cardIds: ['ev_01'] })],
  conclude: [questions, deductionId => ({ type: 'conclude', deductionId, optionId: 'a' })],
  hint: [questions, about => ({ type: 'hint', about })],
};
for (const [name, [ids, action]] of Object.entries(PROBES)) {
  const answers = new Set([...ids, 'zz_99'].map(id => JSON.stringify(early.try(action(id)).error)));
  check(`${name}: no difference between ${ids.length} locked ids and an invented one`, ids.length > 0 && answers.size === 1 && !answers.has(undefined as never), [...answers].join(' | '));
}

finish();
