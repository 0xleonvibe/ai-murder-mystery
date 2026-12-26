// Rules of detective mode (lib/case-engine), one by one, on the neutral fixture. Random games: case-random.test.ts.
// What the client may see: case-isolation.test.ts. Run: npm test case-

import type { CaseAction, CaseFile, CaseState } from '@/types/case';

const { actOf, hasIn, matchTopic, projectCase, recordFreeTalk, scoreCase } = await import('../lib/case-engine/index.ts');
const { nextStep } = await import('../lib/case-engine/hints.ts');
const { solveCase } = await import('../lib/case-engine/solver.ts');
const { miniCase } = await import('./fixtures/mini-case.ts');
const { check, finish } = await import('./support/check.ts');
const { ACT1, ACT2, Game, RIGHT, WIN, advised, ask, confront, inspect, meet, start, visit } = await import('./support/game.ts');

const show = (characterId: string, cardId: string): CaseAction => ({ type: 'show', characterId, cardId });
const refute = (roundId: string, cardId: string): CaseAction => ({ type: 'refute', roundId, cardId });

console.log('Playing the case:');
const perfect = new Game().all(...ACT1, ...ACT2, ...WIN);
check('the intended solution ends perfectly', perfect.state.ending === 'perfect' && perfect.state.stage === 'epilogue');
check('and scores S', scoreCase(miniCase, perfect.state).rank === 'S', JSON.stringify(scoreCase(miniCase, perfect.state)));
check('the truth is shown after a win', Boolean(perfect.view().epilogue?.truth));
const held = solveCase(miniCase).held;
const cardsOf = (state: CaseState): number => state.unlocked.filter(id => /^(ev|st|fa)_/.test(id)).length;
check('the engine reaches exactly the cards the solver promises', cardsOf(perfect.state) === held.end, `${cardsOf(perfect.state)} / ${held.end}`);
check('and as many in act 1', cardsOf(new Game().all(...ACT1).state) === held.act1);
const replay = new Game();
const misled = [...ACT1, ...ACT2, ...WIN].filter(action => {
  const { nextStage } = replay.view();
  replay.do(action);
  return action.type === 'advance' && nextStage !== replay.state.stage;
});
check('the view says where going on leads', misled.length === 0);
const short = new Game({ ...miniCase, interlude: undefined }).all(...ACT1);
check('also in a case without a second act', short.view().nextStage === 'accusation' && short.all({ type: 'advance', from: 'act1' }).state.stage === 'accusation');
const { showdown } = miniCase, spoken = [...showdown.intro, ...showdown.rounds[0].success];
check('partners can read what was said in the showdown', JSON.stringify(new Game().all(...ACT1, ...ACT2, ...WIN.slice(0, 2)).view().showdown?.said) === JSON.stringify(spoken));
check('and the confession', JSON.stringify(perfect.view().epilogue?.said) === JSON.stringify([...showdown.rounds[1].success, ...showdown.confession]));

console.log('Rules:');
let game = new Game().all(...start);
check('R2 a locked scene cannot be entered', game.try(visit('sc_3')).error?.code === 'not_available');
check('R2 an act 2 scene is not on the map in act 1', !game.view().scenes.some(scene => scene.id === 'sc_4') && game.try(visit('sc_4')).error?.code === 'not_available');
check('R3 a scene must be entered before anything in it can be inspected', game.try(inspect('hs_101')).error?.code === 'not_available');
check('R4 evidence must be held to examine it', game.try({ type: 'examine', pointId: 'ex_01' }).error?.code === 'not_available');
check('R5 nobody answers before being met', game.try(ask('tp_01')).error?.code === 'not_available');
game.all(visit('sc_1'));
check('R3 hidden hotspots are neither shown nor usable', !game.view().scenes[0].hotspots.some(hotspot => hotspot.id === 'hs_104') && game.try(inspect('hs_104')).error?.code === 'not_available');
const waiting = (sceneId: string): string => game.view().scenes.find(scene => scene.id === sceneId)!.notYet.map(({ id }) => id).join();
check('R3 but the picture says why something in it does not open', waiting('sc_1') === 'hs_104' && waiting('sc_2') === '');
const first = game.do(inspect('hs_101'));
check('R3 inspecting hands out evidence', first.gained.length === 1 && first.gained[0].id === 'ev_01');
const [searched, untouched] = game.view().scenes[0].hotspots;
check('R3 the spot says what it gave', searched.id === 'hs_101' && searched.gave?.join() === 'ev_01' && !untouched.gave);
const again = game.do(inspect('hs_101'));
check('R3 a second look repeats the text only', again.result === 'noop' && again.lines.length === 1 && !again.gained.length);
game.all(visit('sc_2'));
const spots = () => game.view().scenes.find(scene => scene.id === 'sc_2')!.hotspots.map(({ id }) => id).join();
const closed = [waiting('sc_2'), spots()].join(' ');
game.all(inspect('hs_201'));
check('R3 until it does, and then it is a spot like any other', closed === 'hs_202 hs_201,hs_203' && waiting('sc_2') === '' && spots() === 'hs_201,hs_202,hs_203');
game.state = { ...game.state, unlocked: [...game.state.unlocked, 'ct_01'] };
const over: CaseFile = { ...miniCase, scenes: miniCase.scenes.map(scene => ({ ...scene, hotspots: scene.hotspots.map(spot => (spot.id === 'hs_103' ? { ...spot, notYet: '示例提示。', requires: { none: ['ct_01'] } } : spot)) })) };
check('R1 what `none` has closed is not said to open later', !JSON.stringify(projectCase(over, game.state, { roomId: 'r', code: 'X', rev: 1, detectives: [], llm: 'offline', rects: {}, assets: null }).scenes).includes('hs_103'));

game = new Game().all(...ACT1.slice(0, 17));
const broke = game.do(confront('ch_a', 'st_01', 'ev_02'));
check('R8 the right card breaks the statement', broke.effect === 'breakthrough' && hasIn(game.state)('ct_01'));
check('R2 which opens the locked scene and says so', broke.unlockedScenes.some(scene => scene.id === 'sc_3'));
const statementOf = (id: string) => game.view().statements.find(card => card.id === id);
check('R8 a broken statement is struck through', statementOf('st_01')?.broken === true && statementOf('st_01')?.brokenWith === 'ev_02');
const missed = game.do(confront('ch_b', 'st_04', 'ev_01'));
check('R8 a wrong card costs one credibility', missed.result === 'miss' && game.state.credibility === 4 && game.state.counters.misses === 1);
game.do(confront('ch_b', 'st_04', 'ev_01'));
check('R19 the same wrong card is not charged twice', game.state.credibility === 4 && game.state.counters.misses === 1);
const early = game.do(confront('ch_c', 'st_07', 'ev_04'));
check('R8 the right card at the wrong time is free and points on', early.result === 'miss' && !early.effect && early.lines.length === 1 && game.state.credibility === 4);
const { tried, shown } = game.view().suspects.find(person => person.id === 'ch_c')!;
check('R8 which the view remembers', JSON.stringify(tried) === '[{"statementId":"st_07","cardId":"ev_04","near":true}]' && !shown.length);
const missedPair = game.view().suspects.find(person => person.id === 'ch_b')!;
check('R19 as it does with cards that were wrong', JSON.stringify(missedPair.tried) === '[{"statementId":"st_04","cardId":"ev_01"}]' && missedPair.shown.join() === 'ev_01');
check('R8 a statement cannot be used against itself', game.try(confront('ch_b', 'st_04', 'st_04')).error?.code === 'bad_request');
check('R8 nobody answers for the words of others', game.try(confront('ch_a', 'st_04', 'ev_01')).error?.code === 'not_available');
for (const cardId of ['ev_02', 'ev_03', 'ev_04', 'st_01']) game.do(confront('ch_b', 'st_04', cardId));
check('R9 credibility runs out', game.state.credibility === 0 && game.try(confront('ch_b', 'st_04', 'st_02')).error?.code === 'no_credibility');
const spent = game.state;
game.do({ type: 'hint' });
check('R9 a hint brings it back to 2', game.state.credibility === 2);
const heard = new Game();
heard.state = { ...spent, hintLevels: { [nextStep(miniCase, spent).key]: 3 } };
check('R9 the view offers it for free when there is nothing new to hear', heard.view().hint?.price === 0 && heard.view().hint?.said.length === 3);
game.state = { ...spent, hintLevels: Object.fromEntries(miniCase.scenes.flatMap(scene => [scene.id, ...scene.hotspots.map(hotspot => hotspot.id)]).map(id => [id, 3])) };
game.do({ type: 'hint' });
check('R9 even when this hint was given in full before', game.state.credibility === 2);
game.state = spent;
game.all(ask('tp_03'));
check('R9 so does a new card', game.state.credibility === 2);

game = new Game().all(...ACT1.slice(0, 17));
const half = game.do({ type: 'link', deductionId: 'dd_01', cardIds: ['ev_01', 'ev_02'] });
check('R10 a wrong set says how many cards fit', half.result === 'miss' && half.hits === 1 && game.state.credibility === 5);
check('R10 a wrong set leaves nothing behind', game.view().deductions.every(question => question.proof === undefined));
check('R10 cards that are not held are refused', game.try({ type: 'link', deductionId: 'dd_01', cardIds: ['ev_01', 'ev_08'] }).error?.code === 'not_available');
check('R10 linking works in any order', game.do({ type: 'link', deductionId: 'dd_01', cardIds: ['st_02', 'ev_01'] }).effect === 'linked');
check('R18 the partners can read which question it was', game.view().log.at(-1)?.kind === 'link' && game.view().log.at(-1)?.text === `连上了：${miniCase.deductions[0].question}`);
const doubt = game.do({ type: 'conclude', deductionId: 'dd_01', optionId: 'a' });
game.do({ type: 'conclude', deductionId: 'dd_01', optionId: 'a' });
check('R11 a wrong explanation can be corrected and counts once', doubt.result === 'miss' && game.state.counters.deductionMisses === 1);
const settledWith = () => game.view().deductions.find(question => question.id === 'dd_01')?.proof?.join();
check('R10 the question keeps the cards it was linked with', settledWith() === 'st_02,ev_01');
check('R11 a wrong explanation stays crossed out', game.view().deductions.find(item => item.id === 'dd_01')?.options?.filter(option => option.wrong).map(option => option.id).join() === 'a');
check('R11 the right one becomes a card', game.do({ type: 'conclude', deductionId: 'dd_01', optionId: 'b' }).gained[0]?.id === 'fa_01');
check('R11 the question still shows them when it is solved', settledWith() === 'st_02,ev_01');

const shownAfter = (steps: number) => new Game().all(...ACT1.slice(0, steps)).do(show('ch_a', 'ev_02')).result;
check('R1 what `none` closes is gone', shownAfter(17) === 'ok' && shownAfter(18) === 'miss', `${shownAfter(17)}, ${shownAfter(18)}`);
check('R7 a card without an authored reaction is a free miss', game.do(show('ch_b', 'ev_01')).result === 'miss' && game.state.credibility === 5);
const before = game.state.threads.ch_a.length;
const reacted = game.do(show('ch_a', 'ev_01'));
check('R7 an authored reaction plays once', reacted.lines.length === 1 && game.do(show('ch_a', 'ev_01')).result === 'noop' && game.state.threads.ch_a.length === before + 2);

game = new Game().all(...ACT1);
game.do(show('ch_c', 'ev_04'));
check('R7 both entries for one card can be seen one after the other', game.do(show('ch_c', 'ev_04')).result === 'ok');
game = new Game().all(...ACT1.slice(0, -2), confront('ch_b', 'st_04', 'ev_06'));
check('R8 where two cards break a statement, the one that did is remembered', statementOf('st_04')?.brokenWith === 'ev_06');
delete game.state.breaks;
check('and in a game saved before that, one that could have', statementOf('st_04')?.brokenWith === 'ev_05');

console.log('Flow and permissions:');
game = new Game();
check('R18 only the host starts', game.try({ type: 'begin' }, false).error?.code === 'host_only');
check('nothing can be investigated in the lobby', game.try(visit('sc_1')).error?.code === 'wrong_stage');
game.all(...start);
check('R12 the gate must be open to go on', game.try({ type: 'advance', from: 'act1' }).error?.code === 'gate_closed');
check('R19 a late second tap on 「继续」 does nothing', game.do({ type: 'advance', from: 'prologue' }).result === 'noop' && game.state.stage === 'act1');
game = new Game().all(...ACT1);
check('R12 the interlude follows act 1', game.do({ type: 'advance', from: 'act1' }).effect === 'stage' && game.state.stage === 'interlude' && Boolean(game.view().cutscene));
const opening = game.do({ type: 'advance', from: 'interlude' });
check('act 2 opens new places', actOf(game.state, miniCase) === 2 && opening.unlockedScenes.some(scene => scene.id === 'sc_4'));
const strict: CaseFile = { ...miniCase, gates: { ...miniCase.gates, accuse: { of: ['fa_02'], need: 1 } }, showdown: { ...miniCase.showdown, rounds: miniCase.showdown.rounds.map(round => (round.id === 'sd_2' ? { ...round, cardIds: ['ev_07'] } : round)) } };
const unready = new Game(strict).all(...ACT1, ...ACT2.slice(0, 2));
check('R12 nobody accuses without an answer for every round', !unready.view().canAdvance && unready.try({ type: 'advance', from: 'act2' }).error?.code === 'gate_closed');
check('R12 and can as soon as the last one is found', unready.all(inspect('hs_104')).view().canAdvance);

game = new Game().all(...ACT1, ...ACT2);
check('R13 the form lists every option without marking the right one', JSON.stringify(game.view().accusationForm).includes('示例手法c') && !JSON.stringify(game.view().accusationForm).includes('correct'));
check('withdrawing returns to act 2', game.all({ type: 'withdraw' }).state.stage === 'act2' && game.all({ type: 'advance', from: 'act2' }).state.stage === 'accusation');
const checkpoint = game.state;
const wrong = game.do({ ...RIGHT, culpritId: 'ch_a' } as CaseAction);
check('R13 accusing the wrong person ends the case', game.state.ending === 'wrong' && wrong.lines.length > 0);
check('R16 without showing the truth', !game.view().epilogue?.truth && !JSON.stringify(game.view()).includes('示例真相'));
check('R16 retrying keeps the progress', game.all({ type: 'retry' }).state.stage === 'act2' && !game.state.accusation && hasIn(game.state)('fa_03'));
const cleared = (): string | undefined => game.view().accusationForm?.suspects.filter(({ rejected }) => rejected).map(({ id }) => id).join();
check('R13 the form remembers who was not the one', game.all({ type: 'advance', from: 'act2' }) && cleared() === 'ch_a');
const misjudged = game.all(...WIN).state;

game.state = checkpoint;
game.all(RIGHT, refute('sd_1', 'ev_01'), refute('sd_1', 'ev_01'));
check('R19 a repeated wrong card costs one miss', game.state.counters.showdownMisses === 1);
game.all(refute('sd_1', 'fa_02'));
check('R19 a late card for a round already won is ignored', game.do(refute('sd_1', 'fa_02')).result === 'noop' && game.state.counters.showdownMisses === 1 && game.state.showdownRound === 1);
game.all(refute('sd_2', 'ev_01'), refute('sd_2', 'ev_02'));
check('R14 three misses and the case goes cold', game.state.ending === 'cold' && !game.view().epilogue?.truth);
const cold = game.state;
game.all({ type: 'reveal' });
check('R16 the truth can be asked for', Boolean(game.view().epilogue?.truth) && game.try({ type: 'retry' }).error?.code === 'wrong_stage');
const revealed = game.state;
game.state = cold;
game.all({ type: 'retry' }, { type: 'advance', from: 'act2' });
check('R13 and does not say that it was the right person who got away', cleared() === '');
check('R16 every card may be tried again', game.all(RIGHT).do(refute('sd_1', 'ev_01')).result === 'miss' && game.state.counters.showdownMisses === 1);
const defeated = game.all(...WIN.slice(1)).state;

const endingOf = (...actions: CaseAction[]) => { game.state = checkpoint; return game.all(...actions).state.ending; };
check('R15 a wrong method still solves the case', endingOf({ ...RIGHT, methodId: 'a' } as CaseAction, ...WIN.slice(1)) === 'solved');
check('R15 one slip in the showdown is forgiven', endingOf(RIGHT, refute('sd_1', 'ev_01'), ...WIN.slice(1)) === 'perfect');
check('R15 two are not', endingOf(RIGHT, refute('sd_1', 'ev_01'), refute('sd_1', 'ev_02'), ...WIN.slice(1)) === 'solved');
const lenient: CaseFile = { ...miniCase, gates: { ...miniCase.gates, accuse: { of: ['fa_02'], need: 1 } } };
check('R15 nor is a core question left open', new Game(lenient).all(...ACT1, ...ACT2.slice(0, -3), ACT2.at(-1)!, ...WIN).state.ending === 'solved');

console.log('Score:');
const scoreOf = (state: CaseState, theme = miniCase.theme) => scoreCase({ ...miniCase, theme }, state);
const reasonsIn = (state: CaseState): string => scoreOf(state).parts.flatMap(({ label, reason }) => (reason ? [`${label} ${reason}`] : [])).join('；');
check('only a real case has a murderer to accuse', scoreOf(perfect.state, 'storm').parts[0].label === '指认凶手' && scoreOf(perfect.state).parts[0].label === '指认对了人');
check('what is full needs no reason, what is not has one', scoreOf(perfect.state).parts.every(({ got, max, reason }) => (got < max) === Boolean(reason)) && reasonsIn(perfect.state) === '拆穿证词 还有一句没拆穿', reasonsIn(perfect.state));
const clumsy: CaseState = {
  ...perfect.state, counters: { misses: 4, deductionMisses: 2, hints: 3, showdownMisses: 2, freeQuestions: 0 }, unlocked: perfect.state.unlocked.filter(id => !['ev_01', 'ev_03', 'ev_06', 'fa_03'].includes(id)),
};
check('and it counts what went wrong', reasonsIn(clumsy) === '当面对决 出错牌两次；核心疑问 还有一个没解开，解释选错两次；证物收集 漏了三件；拆穿证词 还有一句没拆穿；使用提示 问了三次，每次扣两分', reasonsIn(clumsy));
const helped = scoreOf({ ...perfect.state, counters: { ...perfect.state.counters, hints: 11 } }).parts.at(-1);
check('hints cost 20 at most', helped?.got === -20 && helped.reason === '问了十一次，最多扣二十分', JSON.stringify(helped));
game.state = checkpoint;
const accusedWrongly = game.all({ ...RIGHT, culpritId: 'ch_a' } as CaseAction, { type: 'reveal' }).state;
check('the right method of the wrong person counts for nothing', scoreOf(accusedWrongly).parts.slice(0, 4).every(({ got }) => got === 0) && reasonsIn(accusedWrongly).startsWith('指认对了人 指错了人；作案手法 人不对，手法不算；作案动机 人不对，动机不算；当面对决 没有走到这一步'), reasonsIn(accusedWrongly));
const verdict = (state: CaseState): string => { const { rank, cap } = scoreOf(state); return [state.ending, rank, cap].join(' '); };
check('R16 a second attempt can win, but not above B, and says why', verdict(misjudged) === 'perfect B misjudged' && verdict(defeated) === 'perfect B retried', `${verdict(misjudged)}, ${verdict(defeated)}`);
check('nobody gets more than a C for being told', verdict(revealed) === 'cold C revealed', verdict(revealed));
check('a rank that was earned needs no excuse', verdict(perfect.state) === 'perfect S ' && verdict(accusedWrongly) === 'wrong C ', verdict(accusedWrongly));

console.log('Time:');
const minutes = (count: number): number => count * 60_000;
game = new Game();
game.now = minutes(1000);
game.do({ type: 'begin' });
for (const [pause, action] of [[3, { type: 'advance', from: 'prologue' }], [45, visit('sc_1')], [0.5, inspect('hs_101')]] as [number, CaseAction][]) { game.now += minutes(pause); game.do(action); }
check('a long silence counts as ten minutes', game.state.clock?.worked === minutes(13.5), String(game.state.clock?.worked));
check('the time goes with the ending', { ...perfect.view().epilogue }.worked === 0 && !('worked' in new Game().view()));

console.log('Hints, tips and free questions:');
game = new Game().all(...start);
check('R17 the price is known beforehand', JSON.stringify(game.view().hint) === JSON.stringify({ said: [], price: 2 }));
const texts = [1, 2, 3].map(() => game.do({ type: 'hint' }).lines[0].text);
check('R17 the view keeps what was said', JSON.stringify(game.view().hint) === JSON.stringify({ said: texts }));
check('R17 three levels, each one clearer', new Set(texts).size === 3 && game.state.counters.hints === 3);
check('R17 the last level is free to repeat', game.do({ type: 'hint' }).result === 'noop' && game.state.counters.hints === 3);
const asked = game.view().log.filter(({ kind }) => kind === 'hint');
check('R17 the whole team can see how often, and what it cost', game.view().hintsUsed === 3 && asked.length === 3 && asked.every(({ cost, text }) => cost === 2 && text === '问了助手'));
check('R17 no hints for questions nobody has thought of', game.try({ type: 'hint', about: 'dd_03' }).error?.code === 'not_available');
game = new Game().all(...start);
const { scenes, evidence, characters, topics, contradictions, deductions, reactions } = miniCase;
game.state.unlocked = [...scenes, ...scenes.flatMap(scene => scene.hotspots), ...evidence, ...evidence.flatMap(item => item.examine ?? []), ...characters, ...topics, ...contradictions, ...deductions.map(item => item.fact)].map(({ id }) => id);
game.state.tried = reactions.map((_, i) => `show:${i}`);
check('R17 going on is free advice, given once', game.view().hint?.price === 0 && game.do({ type: 'hint' }).lines.length === 1 && game.view().hint?.price === undefined && game.view().hint?.said.length === 1 && !game.state.counters.hints && !game.view().log.some(({ kind }) => kind === 'hint'));
const guided = new Game().all(...start);
let steps = 0;
for (; steps < 200 && guided.state.stage !== 'accusation'; steps += 1) guided.do(advised(guided));
check('R17 following hints alone reaches the accusation', guided.state.stage === 'accusation', `stopped at ${guided.state.stage} after ${steps}`);

game = new Game().all(...start);
const { first_scene, first_evidence } = miniCase.assistant.tips;
check('R20 the first scene brings its tip', JSON.stringify(game.do(visit('sc_1')).tip) === JSON.stringify({ key: 'first_scene', text: first_scene }));
check('R20 a tip is given once', !game.do(visit('sc_2')).tip);
check('R20 tips wait for one another', game.do(inspect('hs_101')).tip?.key === 'first_evidence' && !game.do(inspect('hs_102')).tip);
check('R20 the view keeps them', game.view().tips.join() === [first_scene, first_evidence].join());

game.all(meet('ch_a'));
check('a typed question finds its topic', matchTopic(miniCase, game.state, 'ch_a', '你到底是几点到的？')?.topicId === 'tp_01');
check('small talk finds none', matchTopic(miniCase, game.state, 'ch_a', '今天天气不错') === null);
check('topics that are not open yet are not found', matchTopic(miniCase, game.state, 'ch_a', '仓库的钥匙你借给谁了') === null);
game.all(ask('tp_01'));
check('an answered topic is found again, but marked', matchTopic(miniCase, game.state, 'ch_a', '你几点到的')?.asked === true);
check('where two fit equally well, the one that is still open wins', matchTopic(miniCase, game.state, 'ch_a', '你到场的时候盒子还在吗')?.topicId === 'tp_02');
const talked = recordFreeTalk(game.state, { characterId: 'ch_a', question: '你喜欢下雨吗？', answer: { speaker: 'ch_a', text: '还行。', emotion: 'smile' } }, { now: 3000, byPublicId: 'p1', newId: () => 'x' });
check('improvised talk is marked and gives nothing', talked.entry.improvised === true && talked.state.unlocked.length === game.state.unlocked.length && talked.state.counters.freeQuestions === 1);
check('and takes time as well', recordFreeTalk({ ...game.state, clock: { worked: 5, at: 1000 } }, { characterId: 'ch_a', question: '？', answer: { speaker: 'ch_a', text: '。' } }, { now: 1300, byPublicId: 'p1', newId: () => 'x' }).state.clock?.worked === 305);

finish();
