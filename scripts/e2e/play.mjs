// Plays a case the way somebody does who has a tablet and no manual: every move of the only safe route
// (scripts/dev/route.ts), with a few mistakes on the way, from the lamp on the front page to the rank. With a finger in both
// browser engines at the four sizes people play at, and once with nothing but the keyboard. What it looks for, and the
// options it takes: see robot.mjs.
//
//   node scripts/e2e/play.mjs w13 [caseId] [--parts whole,keys,wrong,reload,back,shelf,aside,large] [--from 28] …
//
// The screens are read by order, role, name and data attribute, with the help of the view that the page itself has fetched.

import { randomUUID } from 'node:crypto';

import { asOffered } from '../../tests/support/options.ts';
import { RemoteRoom } from '../dev/room.ts';
import { right, route } from '../dev/route.ts';
import { LOOK_MS, Player, base, codeOf, file, from, indexOf, playAll, sleep, slot, until } from './robot.mjs';

const steps = route(file);

/** What a player has to find out is left out of every report. */
const ANSWERS = ['statementId', 'cardId', 'cardIds', 'optionId', 'culpritId', 'methodId', 'motiveId'];
const nameOf = action => Object.entries(action).filter(([key]) => !ANSWERS.includes(key)).map(([, value]) => value).join(' ');
/** The same for the same move, in whatever order its cards were picked. */
const keyOf = action => JSON.stringify(Object.entries(action).map(([key, value]) => [key, [value].flat().sort()]).sort());

/** What plays on top of a screen, topmost first, and what a person touches to get on. */
const INTERLUDES = [
  // What goes by itself: the title of a scene as well, unless somebody is in a hurry.
  ...['.opening', '.change', '.cutscene-wait', '.tear[data-leaving]', '.cinema:has(> .cinema-title:not([data-over]))', '.cinema[data-leaving]', '[data-filed]', '.talk-waiting', '.showdown[data-ripping]'].map(scene => [scene]),
  ['.tear', '.tear-next'],
  ['.cinema', '.cinema-next', '.cinema'],
  ['.places', '.places .stub:not([data-tone=zhu])'],
  ['.conclusion', '.conclusion .stub[data-tone=zhu]'],
  ['.find-tag', '.find-tag .stub[data-tone=zhu]'],
  ['.reminder', '.reminder .text-button:last-child'],
  ['.setback', '.setback', '.cover-next'],
  ['.lines', '.lines .spoken', '.lines'],
  ['.discovery', '.discovery .stub[data-tone=zhu]'],
  ['.search-note', '.search-note'],
  ['.search[data-telling]', '.introduction .spoken'],
  ['.spoken:has(> .spoken-next[aria-label=显示整句], > .spoken-next[data-ready]):not(.layer *)', '.spoken'],
  ['.spoken:not(.layer *)'],
  ['.go-on', '.go-on'],
  ['.talk:has(.talk-page[inert])'],
  ['.showdown[data-played]'],
  // The seal is on the question already, and nothing has been said about it yet.
  ['.question[data-phase=explain]:has(.question-seal)'],
];

/** What has to be on the screen as often as in the view: its home, one of it, and all of them. */
const LISTS = [
  ['[aria-label=现场图]', '.place-button', ({ scenes }) => scenes],
  ['.search', '.hotspot', ({ scenes }, id) => scenes[indexOf(scenes, id)]?.hotspots],
  ['.talk-lineup', '.suspect', ({ suspects }) => suspects],
  ['.talk-topics', '.option', ({ suspects }, id) => suspects[indexOf(suspects, id)]?.topics],
  ['.tag-wall', '.card', ({ evidence }) => evidence],
  ['.question-list', '.question-note', ({ deductions }) => deductions],
  ['.tray:has(.tray-filter:nth-of-type(2)[aria-pressed=true])', '.card', ({ evidence }) => evidence],
  ['.tray:has(.tray-filter:nth-of-type(4)[aria-pressed=true])', '.card', ({ facts }) => facts],
  // One that shows everything. Whoever is about to be disproved has one card less in front of them.
  [':is(.board, .showdown, .talk[data-panel=show]) .tray[data-dealt]:not(:has(.tray-key[aria-pressed=true]:not(.tray-keys > :first-child)))', '.card', ({ evidence, statements, facts }) => [...evidence, ...statements, ...facts]],
];

/** The stages of this case that have no map, and what they look like. */
const STAGES = Object.entries({ interlude: '.cinema', accusation: '.accusation', showdown: '.showdown' }).filter(([stage]) => steps.some(step => step.stage === stage));
/** The last ones of the file, when it is closed. */
const PAGES = ['结局', '真相', '回放', '后来', '评分'];

const countUntil = type => steps.findIndex(({ action }) => action.type === type);
/** A room in which others have taken the first of the steps. */
async function roomAfter(count) {
  const room = await RemoteRoom.open(slot, file.id);
  await room.play(...steps.slice(0, count).map(({ action }) => action));
  return room;
}

/** Somebody with a case to solve. The moves have the names they have in the contract, and take the ids of the case file. */
class Detective extends Player {
  interludes = INTERLUDES;
  lists = LISTS;
  signs = `:is([aria-label=现场图], [aria-label=助手], .search, .talk-lineup, .talk, .dossier-page, .board, .closeup, .layer-panel, .chapters, .keepsake-card, ${STAGES.map(([, sign]) => sign)})`;
  screens = {
    map: () => this.section('地图', 'map'),
    scene: () => this.enter(this.view.scenes.find(({ visited }) => visited).id),
    'line-up': () => this.section('问话', 'talk'),
    person: () => this.face(this.somebody.id),
    topics: async () => { await this.face(this.somebody.id); await this.panel('topics', '话题'); },
    show: async () => { await this.face(this.somebody.id); await this.panel('show', '出示'); },
    file: () => this.fileTab('证物'),
    statements: () => this.fileTab('证词'),
    people: () => this.fileTab('人物'),
    timeline: () => this.fileTab('时间线'),
    evidence: () => this.pickUp(this.view.evidence[0].id),
    board: () => this.section('推理', 'board'),
    question: () => this.openQuestion(this.view.deductions[0].id),
    help: () => this.section('助手', 'help'),
    settings: async () => { await this.section('地图', 'map'); await this.tap(this.find('button[aria-label=设置]'), '设置'); },
    ...Object.fromEntries(STAGES.map(([stage, sign]) => [stage, async () => { await this.othersGoOn(stage); await this.find(sign).waitFor(); }])),
    ...Object.fromEntries(PAGES.map(page => [page, () => this.turnTo(page)])),
    keepsake: async () => { await this.turnTo('评分'); await this.tap(this.stub('合上案卷'), '合上案卷'); await this.find('.keepsake-card').waitFor(); },
  };

  /** Comes late: the others know everything but the conclusions. */
  async joinOthers() {
    this.played = countUntil('conclude');
    this.others = await roomAfter(this.played);
    return this.others;
  }
  /** Until they have got to this stage, and the page has heard of it. */
  async othersGoOn(stage) {
    const end = stage === 'epilogue' ? steps.length : steps.findIndex(step => step.stage === stage);
    await this.others.play(...steps.slice(this.played, end).map(({ action }) => action));
    this.played = end;
    await until(() => this.view.stage === stage, `the news of the ${stage}`);
    // Nobody is torn out of a scene: a slip says that the others have gone on, and leads after them.
    if (stage !== 'interlude' && await this.find('.cinema').count()) await this.tap(this.find('.ticker button'), '跟上');
    await this.watch();
  }

  /** Of this case on this device, the newest first. */
  get games() {
    return this.cases[indexOf(this.cases, file.id)].games ?? [];
  }
  /** Whom the player has spoken to last. */
  get somebody() {
    return this.view.suspects.findLast(({ met }) => met);
  }

  /** `cutscene`: also taps away what tells the story between the acts. That is a move of its own. */
  watch({ cutscene = false, ...options } = {}) {
    return super.watch({ upTo: cutscene ? undefined : '.cinema', ...options });
  }

  /** Does something the server has to hear of, and compares that with what was meant. Resolves when it has been watched. */
  async send(action, gesture) {
    const response = await this.request('case', gesture), { action: heard } = response.request().postDataJSON();
    if (keyOf(heard) !== keyOf(action)) throw new Error(`the page has sent something else: ${nameOf(heard)}`);
    const { outcome, view } = await response.json();
    this.know(view);
    await this.watch();
    return outcome;
  }
  /** One step of the route. */
  play(action) {
    const instead = () => this.context.request.post(`${base}/api/room/${this.view.roomId}/case`, { data: { requestId: randomUUID(), action: asOffered(action, file, this.view) } });
    return this.move(action.type, () => this[action.type](action), { name: nameOf(action), instead });
  }

  // ── from screen to screen ──

  async section(label, screen) {
    await this.putBack();
    if (!this.isAt(screen, null)) await this.tap(this.find('.rail button', { hasText: label }), label);
  }
  /** What lies open under the lamp covers everything else. */
  async putBack() {
    await this.watch();
    if (await this.find('.closeup').count()) await this.tap(this.stub('放回去'), '放回去');
  }
  async enter(sceneId) {
    if (this.isAt('scene', sceneId)) return;
    await this.section('地图', 'map');
    await this.tap(this.find('.place-button').nth(indexOf(this.view.scenes, sceneId)), 'a place on the map');
    await this.find('.search').waitFor();
  }
  async face(characterId) {
    if (this.place.screen === 'person' && this.place.id === characterId) return;
    await this.section('问话', 'talk');
    await this.tap(this.find('.suspect').nth(indexOf(this.view.suspects, characterId)), 'somebody in the line-up');
    await this.find('.talk').waitFor();
  }
  async panel(panel, label) {
    await this.watch();
    if (await this.find(`.talk[data-panel=${panel}]`).count()) return;
    await this.layDown();
    await this.tap(this.stub(label), label);
  }
  /** As long as somebody holds a sentence or a card against a person, the other ways to go on are out of sight. */
  async layDown() {
    for (const key of [this.find('.talk-duel .text-button'), this.stub('算了')]) if (await key.count()) await this.tap(key, 'the way back to the stubs');
  }
  async fileTab(label) {
    if (this.place.screen === 'file') await this.putBack();
    else await this.section('卷宗', 'file');
    const tab = this.find('[role=tab]', { hasText: label });
    if (await tab.getAttribute('aria-selected') !== 'true') await this.tap(tab, `the tab ${label}`);
  }
  async pickUp(evidenceId) {
    if (this.place.screen === 'file' && this.place.id === evidenceId) return;
    await this.fileTab('证物');
    await this.tap(this.find('.tag-wall .card').nth(indexOf(this.view.evidence, evidenceId)), 'a tag in the file');
    await this.find('.closeup').waitFor();
  }
  /** In the closed file. */
  async turnTo(page) {
    await this.othersGoOn('epilogue');
    const key = this.find('.closing-key button'), tab = this.find('.chapters [role=tab]', { hasText: page });
    await this.find(':is(.closing-key button, .chapters)').waitFor();
    if (await key.count()) await this.tap(key, '翻开案卷', { inSight: true });
    await tab.waitFor();
    if (await tab.getAttribute('aria-selected') !== 'true') await this.tap(tab, `the page ${page}`);
  }
  async openQuestion(deductionId) {
    if (this.place.screen !== 'board') await this.section('推理', 'board');
    await this.find('.board').waitFor();
    await this.watch();
    const note = this.withText('.question-note', this.view.deductions[indexOf(this.view.deductions, deductionId)].question), back = this.find('.question-back');
    if (this.place.id !== deductionId && await back.count()) await this.tap(back, '全部疑问');
    if (await note.count() && await note.getAttribute('aria-current') !== 'true') await this.tap(note, 'a question on the board');
  }

  /** Takes a card from the tray. Out of a full hand it is picked by its kind, and also if the tray shows another kind. */
  async draw(cardId) {
    const { evidence, statements, facts } = this.view, hand = [...evidence, ...statements, ...facts];
    const { kind } = hand[indexOf(hand, cardId)], filter = this.find('.tray-filter').nth(['evidence', 'statement', 'fact'].indexOf(kind) + 1);
    const card = this.find(`.tray-cards [data-card="${cardId}"]`);
    await this.find('.tray-cards .card').first().waitFor();
    if ((hand.length > 8 || !await card.count()) && await filter.getAttribute('aria-pressed') !== 'true') await this.tap(filter, 'a filter of the tray');
    await this.watch();
    if (await card.getAttribute('data-selected') === null) await this.tap(card, 'a card in the tray');
  }

  // ── the moves ──

  async begin(action) {
    await this.openBook(file.id);
    await this.write(this.find('.field-line'), '落款', '沈砚');
    await this.page.keyboard.press('Enter');
    await this.send(action, async () => {
      await this.press(this.ink('开始'), '开始', { inSight: true });
      if (!this.games.some(({ finished }) => !finished)) return;
      // Whoever is in the middle of the case is asked once whether they mean it.
      await this.ink('另开一局').waitFor();
      await sleep(LOOK_MS);
      await this.press(this.ink('另开一局'), '另开一局', { inSight: true });
    });
  }
  visit(action) {
    return this.send(action, () => this.enter(action.sceneId));
  }
  async inspect(action) {
    const scene = this.view.scenes.find(({ hotspots }) => indexOf(hotspots, action.hotspotId) >= 0);
    await this.enter(scene.id);
    // Where two of them overlap, the game decides which one is meant. Its mark is where a finger finds it.
    return this.send(action, () => this.tap(this.find('.hotspot').nth(indexOf(scene.hotspots, action.hotspotId)).locator('.spot'), `the place ${action.hotspotId}`, { family: '.hotspot' }));
  }
  async examine(action) {
    const item = this.view.evidence.find(({ points }) => indexOf(points, action.pointId) >= 0);
    await this.pickUp(item.id);
    const ring = this.find('.closeup :is(.detail, .ringed)').nth(indexOf(item.points, action.pointId));
    await sleep(LOOK_MS); // until the thing has been measured and lies there
    if (await ring.getAttribute('data-hidden') !== null) await this.press(this.stub('翻到背面'), '翻到背面');
    await this.send(action, () => this.press(ring, `the ring ${action.pointId}`));
    await this.tap(this.find('.finding .text-button'), '记下', { inSight: true });
    if (this.view.evidence[indexOf(this.view.evidence, item.id)].points.every(({ text }) => text !== undefined)) await this.putBack();
  }
  meet(action) {
    return this.send(action, () => this.face(action.characterId));
  }
  async ask(action) {
    const person = this.view.suspects.find(({ topics }) => indexOf(topics, action.topicId) >= 0);
    await this.face(person.id);
    await this.panel('topics', '话题');
    return this.send(action, () => this.tap(this.withText('.talk-topics .option', person.topics[indexOf(person.topics, action.topicId)].label), 'a topic'));
  }
  async confront(action) {
    await this.face(action.characterId);
    await this.panel('break', '拆穿');
    const claim = this.withText('.talk-claims button', this.view.statements[indexOf(this.view.statements, action.statementId)].title);
    if (!await claim.count()) await this.layDown();
    if (await claim.getAttribute('aria-pressed') !== 'true') await this.tap(claim, 'a statement');
    await this.draw(action.cardId);
    return this.send(action, () => this.tap(this.ink('当面对质'), '当面对质', { inSight: true }));
  }
  /** In front of somebody: puts a thing on the table. If the case has no answer to it, the model makes one up. */
  async show(action) {
    await this.panel('show', '出示');
    await this.draw(action.cardId);
    return this.send(action, () => this.tap(this.stub(/^给.看$/), '给他看', { inSight: true }));
  }
  async link(action) {
    await this.openQuestion(action.deductionId);
    // What was tried before still lies there.
    const inSlots = await this.find('.slot[data-card]').evaluateAll(slots => slots.map(({ dataset }) => dataset.card));
    for (const id of inSlots.filter(card => !action.cardIds.includes(card))) await this.tap(this.find(`.slot[data-card="${id}"] .card`), 'a card in its slot');
    for (const id of action.cardIds.filter(card => !inSlots.includes(card))) await this.draw(id);
    return this.send(action, () => this.tap(this.ink('连起来'), '连起来', { inSight: true }));
  }
  async conclude(authored) {
    const action = asOffered(authored, file, this.view);
    await this.openQuestion(action.deductionId);
    const { options } = this.view.deductions[indexOf(this.view.deductions, action.deductionId)];
    await this.tap(this.find('.explanations .option').nth(indexOf(options, action.optionId)), 'an explanation');
    return this.send(action, () => this.tap(this.ink('定下来'), '定下来', { inSight: true }));
  }
  async hint(action) {
    await this.section('助手', 'help');
    return this.send(action, () => this.tap(this.find('.strip-flap').first(), 'the strip of the assistant'));
  }
  async advance(action) {
    // A cutscene goes on by itself as soon as it is over.
    if (action.from === 'prologue' || action.from === 'interlude') {
      await this.find('.cinema').waitFor();
      return this.send(action, () => this.watch({ cutscene: true }));
    }
    await this.section('地图', 'map');
    return this.send(action, () => this.tap(this.find('.map-onward .ink-button'), 'the way on, on the map', { inSight: true }));
  }
  async accuse(authored) {
    const action = asOffered(authored, file, this.view), { suspects, methods, motives } = this.view.accusationForm;
    for (const [blank, options, id] of [['culprit', suspects, action.culpritId], ['method', methods, action.methodId], ['motive', motives, action.motiveId]]) {
      const row = this.find(`.petition-row[data-blank=${blank}]`);
      await this.watch();
      if (await row.getAttribute('aria-expanded') !== 'true') await this.tap(row, 'a blank of the report');
      await this.tap(this.find(blank === 'culprit' ? '.choices-photograph' : '.choices-slip').nth(indexOf(options, id)), `a choice for the ${blank}`);
      await this.find(`.petition-row[data-blank=${blank}]:not([data-empty])`).waitFor();
      await sleep(LOOK_MS); // the choices go, and the page moves up or down
    }
    return this.send(action, () => this.hold(this.find('.seal-bar'), '按住，落印', this.find('.accusation[data-sealed]')));
  }
  withdraw(action) {
    return this.send(action, () => this.tap(this.find('.plate-key', { hasText: '回去再查' }), '回去再查'));
  }
  retry(action) {
    return this.send(action, () => this.tap(this.stub('回到现场'), '回到现场'));
  }
  async refute(action) {
    await this.draw(action.cardId);
    return this.send(action, () => this.tap(this.ink('拍回去'), '拍回去', { inSight: true }));
  }

  /** Every page of the file, then the keepsake, then home, where the case has a rank now, and back once more. */
  async close() {
    await this.tap(this.find('.closing-key button'), '翻开案卷', { inSight: true });
    for (const next = this.stub('接着看'); await next.count(); await this.tap(next, '接着看')) {
      const page = await this.find('[role=tab][aria-selected=true]').textContent();
      if (page.includes('回放')) await this.watchReplay();
      while (await this.stub('下一位').count()) await this.tap(this.stub('下一位'), '下一位');
      await sleep(LOOK_MS);
    }
    await this.find('.score-rank .stamp').waitFor();
    await this.tap(this.stub('合上案卷'), '合上案卷');
    await this.find('.keepsake-card').waitFor();
    const { code, epilogue } = this.view;
    await this.leave(() => this.tap(this.stub('回首页'), '回首页'));
    await this.takeBook(file.id);
    await this.find(`.home-verdict [data-kind=rank-${epilogue.truth.score.rank}]`).waitFor();
    await this.comeIn(code);
  }
  async watchReplay() {
    await this.tap(this.find('.pace-key', { hasText: '快' }), '快');
    await this.find('.replay li[data-told]').nth(1).waitFor({ timeout: 30_000 });
    // On a busy machine it may be over before anybody has stopped it.
    const isOver = () => this.stub('重放').isVisible();
    if (!await isOver()) await this.tap(this.stub('暂停'), '暂停').catch(async error => { if (!await isOver()) throw error; });
    await this.tap(this.find('.replay button').last(), 'an entry of the replay');
  }

  // ── what a person tries out ──

  /** In the open book: goes on with one of the games that have been played of it. */
  async takeGame(code) {
    const list = this.find('[aria-label=玩过的局]'), rest = list.locator('.text-button', { hasText: /^还有/ }), ways = list.locator('.played-way');
    if (await rest.count()) await this.press(rest, 'the rest of the games');
    const listed = await ways.count();
    if (listed !== this.games.length) await this.problem('not every game is in the list', `${listed} instead of ${this.games.length}`);
    await this.arrive(code, () => this.press(ways.nth(this.games.findIndex(game => game.code === code)), 'a game in the list'));
  }

  async askFreely() {
    await this.tap(this.stub('自由提问'), '自由提问');
    await this.write(this.find('.talk-ask .field-line'), 'the line for a question', '昨晚你在哪里？');
    await this.request('case/ask', () => this.press(this.find('.field-submit'), '问'));
    await this.watch({ quiet: 1000 });
    await this.press(this.find('.talk-ask > button'), '收起，不问了');
  }

  /** On the board: reads a card under a resting finger, then pulls it into a slot and puts it back. */
  async handleCard() {
    const card = this.find('.tray-cards .card').first(), reading = this.find('.question-reading');
    await this.hold(card, 'a card in the tray', reading);
    await reading.waitFor({ state: 'detached' });
    const start = await this.aim(card, 'a card in the tray'), end = await this.aim(this.find('.slot').first(), 'a slot', { family: '.question' });
    await this.drag([start.x, start.y], [end.x, end.y]);
    await this.tap(this.find('.slot[data-card] .card').first(), 'a card in its slot');
  }

  /** Turns it with a finger, comes closer by touching it twice, and goes away again. */
  async handleThing() {
    const thing = this.find('.specimen-picture'), pose = () => thing.evaluate(({ style }) => style.transform);
    const { x, y } = await this.aim(this.find('.specimen'), 'a thing in the hand', { family: '.closeup' }), before = await pose();
    await this.drag([x, y], [x + 90, y + 30]);
    if (await pose() === before) await this.problem('a thing in the hand does not turn under a finger');
    for (const state of ['attached', 'detached']) {
      for (let times = 0; times < 2; times += 1) await this.page.touchscreen.tap(x, y);
      await this.page.locator('.closeup[data-near]').waitFor({ state, timeout: LOOK_MS * 4 }).catch(() => this.problem(`a thing in the hand does not come ${state === 'attached' ? 'closer' : 'back'} after two touches`));
      await sleep(LOOK_MS);
    }
  }

  /** Every switch there and back again, every key of a row, every knob. */
  async trySettings() {
    const change = async (control, name, state) => {
      const before = await control.evaluate(state);
      await this.press(control, name);
      if (await control.evaluate(state) === before) await this.problem(`${name} does not change by a touch`);
    };
    for (const lever of await this.find('.settings .switch').all()) for (let times = 0; times < 2; times += 1) await change(lever, 'a switch in the settings', element => element.ariaChecked);
    for (const key of await this.find('.settings .key').all()) if (!await key.evaluate(element => element.control.checked)) await change(key, 'a key in the settings', element => element.control.checked);
    for (const knob of await this.find('.settings input[type=range]').all()) await change(knob, 'a knob in the settings', element => element.value);
  }
}

// ───────────────────────── what a person gets wrong, or tries out ─────────────────────────

/** Taken once in every case: right before the first move of this kind, or before the end of this act. */
const DETOURS = {
  async inspect(player, { hotspotId }) {
    await player.enter(player.view.scenes.find(({ hotspots }) => indexOf(hotspots, hotspotId) >= 0).id);
    const lens = player.find('.search-lens'), dark = player.find('.search[data-dark]');
    await player.tap(lens, 'the lens');
    await dark.waitFor();
    await player.tap(lens, 'the lens');
    if (!player.byKeys) await player.hold(player.find('.scene-view'), 'the picture', player.find('.scene[data-lit]'));
    await dark.waitFor({ state: 'detached' });
  },
  async confront(player, action) {
    const proofs = file.contradictions.filter(({ statementId }) => statementId === action.statementId).flatMap(({ cardIds }) => cardIds);
    const { evidence, statements } = player.view, wrong = [...evidence, ...statements].find(({ id }) => id !== action.statementId && !proofs.includes(id));
    await player.confront({ ...action, cardId: wrong.id });
    await player.show({ type: 'show', characterId: action.characterId, cardId: evidence[0].id });
    await player.askFreely();
  },
  async link(player, action) {
    const { proofs } = file.deductions[indexOf(file.deductions, action.deductionId)], { evidence, statements } = player.view;
    const wrong = [...evidence, ...statements].map(({ id }) => id).filter(id => !proofs.flat().includes(id));
    await player.openQuestion(action.deductionId);
    if (!player.byKeys) await player.handleCard();
    await player.link({ ...action, cardIds: [...wrong, ...action.cardIds].slice(0, action.cardIds.length) });
  },
  conclude: (player, action) => player.conclude({ ...action, optionId: wrongOf(file.deductions[indexOf(file.deductions, action.deductionId)].options) }),
  async act1(player) {
    await player.hint({ type: 'hint' });
    await player.comeBack();
  },
  async accuse(player) {
    const { act } = player.view;
    await player.withdraw({ type: 'withdraw' });
    await player.advance({ type: 'advance', from: `act${act}` });
  },
  async refute(player, action) {
    const { cardIds } = file.showdown.rounds[indexOf(file.showdown.rounds, action.roundId)];
    await player.refute({ ...action, cardId: player.view.evidence.find(({ id }) => !cardIds.includes(id)).id });
  },
};
const wrongOf = options => options.find(({ correct }) => !correct).id;

// ───────────────────────── the parts ─────────────────────────

const PARTS = {
  /** From the lamp to the rank on the front page. */
  async whole(player) {
    const start = Number(from) || 1, taken = new Set();
    if (start > 1) await player.enterRoom(await roomAfter(start - 1));
    else await player.lightLamp();
    for (const { action } of steps.slice(start - 1)) {
      const kind = action.from ?? action.type, detour = !taken.has(kind) && DETOURS[kind];
      taken.add(kind);
      if (detour) await player.move(`detour: ${kind}`, () => detour(player, action));
      await player.play(action);
    }
    await player.move('close', () => player.close());
  },

  /**
   * The same without a finger: every control has to be reached by Tab, and the focus may never be lost. Not in WebKit:
   * Safari leaves out the buttons on the way from one to the next, unless it is told otherwise.
   */
  keys: player => PARTS.whole(player),

  /** Somebody innocent is accused, and the case is taken up again. */
  async wrong(player) {
    await player.enterRoom(await roomAfter(countUntil('accuse')));
    const { solution } = file, { act, accusationForm: { suspects } } = player.view;
    await player.accuse({ type: 'accuse', culpritId: suspects.find(({ id }) => id !== solution.culpritId).id, methodId: wrongOf(solution.methods), motiveId: wrongOf(solution.motives) });
    await player.retry({ type: 'retry' });
    await player.enter(player.view.scenes[0].id);
    await player.advance({ type: 'advance', from: `act${act}` });
    await player.accuse({ type: 'accuse', culpritId: solution.culpritId, methodId: right(solution.methods), motiveId: right(solution.motives) });
    await player.find('.showdown').waitFor();
  },

  /** Every screen, loaded again. In the showdown the accused repeats what has to be disproved. */
  async reload(player) {
    await player.enterRoom(await player.joinOthers());
    await player.everyScreen(name => (name === 'showdown' ? player.load().then(player.screens[name]) : player.loadAgain(name)));
  },

  /** The back key on every screen, and from the shelf back into the room. It never throws a report away: that is taken back. */
  async back(player) {
    const room = await player.joinOthers(), code = codeOf(room);
    await player.takeSeat(room);
    await player.lightLamp();
    await player.comeIn(code);
    await player.everyScreen(async name => {
      if (name === 'accusation') {
        await player.send({ type: 'withdraw' }, () => player.page.evaluate(() => history.back()));
        player.played -= 1; // the way there is still before the others
      } else if (await player.goBack(name)) await player.comeIn(code);
    });
  },

  /** Several games of the same case: every one of them can be gone on with, and another one be begun. */
  async shelf(player) {
    const codes = [];
    for (const played of [steps.length, 0, 1, countUntil('meet'), countUntil('conclude')]) {
      const room = await roomAfter(played);
      await player.takeSeat(room);
      codes.push(codeOf(room));
    }
    await player.lightLamp();
    // First the one that was left last.
    await player.comeIn(codes.at(-1));
    for (const code of codes) {
      await player.lightLamp();
      await player.openBook(file.id);
      await player.takeGame(code);
    }
    await player.lightLamp();
    await player.begin({ type: 'begin' });
    if (codes.includes(player.view.code)) await player.problem('no other game has begun');
  },

  /** What no case leads to: the settings, the invitation, the record of somebody, a thing in the hand, a word of the assistant. */
  async aside(player) {
    const room = await player.joinOthers(), knob = player.find('button[aria-label=设置]');
    await player.lightLamp();
    await player.openAndClose('the settings on the front page', () => player.press(knob, '设置'));
    await player.press(knob, '设置');
    await player.trySettings();
    await player.closeLayer();
    await player.openBook(file.id);
    await player.press(player.find('.text-button', { hasText: '约人同查' }), '约人同查');
    const address = await player.find('.invite-address').textContent(), { host, pathname } = new URL(player.page.url());
    if (address !== host + pathname) await player.problem('the invitation leads somewhere else');
    await player.press(player.find('.plaque-send'), '复制');
    await player.find('.remark', { hasText: '复制好了' }).waitFor({ timeout: LOOK_MS * 4 }).catch(() => player.problem('the address of the room cannot be copied'));

    await player.enterRoom(room);
    await player.openAndClose('the settings', () => player.tap(knob, '设置'));
    await player.screens.person();
    await player.openAndClose('the record of somebody', () => player.tap(player.find('.talk-head button'), '全部记录'));
    await player.pickUp(player.view.evidence.find(({ document }) => !document).id);
    if (!player.byKeys) await player.handleThing();
    await player.section('助手', 'help');
    const words = player.find('.company-note'), before = await words.textContent();
    await player.tap(player.find('.company'), 'the assistant');
    if (await words.textContent() === before) await player.problem('the assistant has nothing more to say');
  },

  /** Every screen in the largest type, with nothing moving, and with the device turned on its side and back. */
  async large(player) {
    await player.context.addInitScript(() => localStorage.setItem('mm:settings', JSON.stringify({ fontScale: 1.3, reduceMotion: true })));
    await player.enterRoom(await player.joinOthers());
    await player.everyScreen(() => player.turnTwice());
  },
};

await playAll(Detective, PARTS, { sizes: 'ipad-tab,ipad-v,iphone-tab,phone-h', once: ['keys', 'shelf'] });
