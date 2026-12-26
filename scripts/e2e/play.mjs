// Plays whole cases of the detective mode alone, from the lamp on the front page to the truth, with a finger, in both browser
// engines and at the four sizes people play at. How it touches and looks, what it takes for a problem, and its options: see
// robot.mjs.
//
//   node scripts/e2e/play.mjs w13 [caseId] [--parts whole,wrong,reload,back,aside,large,keys] [--from 28] …
//
// What to do next comes from route.ts, by id. The screens are read by order, role and data attribute, with the help of the
// view that the page itself has fetched.

import { randomUUID } from 'node:crypto';

import { RemoteRoom } from '../dev/room.ts';
import { right, route } from '../dev/route.ts';
import { LOOK_MS, Player, base, codeOf, file, from, indexOf, playAll, sleep, slot, until } from './robot.mjs';

const steps = route(file);

const nameOf = action => Object.values(action).flat().join(' ');
/** The same for the same move, in whatever order its cards were picked. */
const keyOf = action => JSON.stringify(Object.entries(action).map(([key, value]) => [key, [value].flat().sort()]).sort());

/** What plays on top of a screen, topmost first, and what a person touches to get on. */
const INTERLUDES = [
  ...['.opening', '.change', '.cutscene-wait', '.tear[data-leaving]', '.cinema[data-leaving]', '[data-filed]', '.talk-waiting', '.showdown[data-ripping]'].map(scene => [scene]),
  ['.tear', '.tear-next'],
  ['.cinema', '.cinema-next'],
  ['.places', '.places .stub:not([data-tone=zhu])'],
  ['.conclusion', '.conclusion .text-button'],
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
  ['.explanations [aria-pressed=true]'],
];

/** What has to be on the screen as often as in the view: its home, one of it, and all of them. */
const LISTS = [
  ['.map-board', '.place-button', ({ scenes }) => scenes],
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
const STAGES = Object.entries({ interlude: '.cinema', accusation: '.accusation', showdown: '.showdown', epilogue: '.closing' })
  .filter(([stage]) => stage === 'epilogue' || steps.some(step => step.stage === stage));

class Detective extends Player {
  interludes = INTERLUDES;
  lists = LISTS;
  signs = `:is(.case-map, .search, .talk-lineup, .talk, .dossier-page, .board, .helper-page, .closeup, .layer-panel, ${STAGES.map(([, sign]) => sign)})`;
  screens = {
    map: () => this.section('地图', 'map'),
    scene: () => this.enter(this.view.scenes.find(({ visited }) => visited).id),
    'line-up': () => this.section('问话', 'talk'),
    person: () => this.face(this.somebody),
    topics: async () => { await this.face(this.somebody); await this.panel('topics', '话题'); },
    show: async () => { await this.face(this.somebody); await this.panel('show', '出示'); },
    file: () => this.section('卷宗', 'file'),
    statements: () => this.fileTab('证词'),
    people: () => this.fileTab('人物'),
    timeline: () => this.fileTab('时间线'),
    evidence: () => this.pickUp(this.view.evidence[0].id),
    board: () => this.section('推理', 'board'),
    question: () => this.openQuestion(this.view.deductions[0].id),
    help: () => this.section('助手', 'help'),
    settings: async () => { await this.section('地图', 'map'); await this.tap(this.find('.knob'), '设置'); },
    ...Object.fromEntries(STAGES.map(([stage, sign]) => [stage, async () => { await this.othersGoOn(stage); await this.watch(); await this.find(sign).waitFor(); }])),
  };

  /** Somebody this player has met. */
  get somebody() {
    return this.view.suspects.findLast(({ met }) => met).id;
  }

  // ── with others in the room ──

  /** Comes late: the others know everything but the conclusions. */
  async joinOthers() {
    this.others = await RemoteRoom.open(slot, file.id);
    this.played = 0;
    await this.othersPlay(({ action }) => action.type === 'conclude');
    return this.others;
  }
  /** Until this stage has come, and the page has heard of it. */
  async othersGoOn(stage) {
    await this.othersPlay(step => step.stage === stage);
    await until(() => this.view.stage === stage, `the news of the ${stage}`);
  }
  /** Up to the first step for which this is true, or to the end. */
  async othersPlay(isEnough) {
    const end = steps.findIndex(isEnough), next = steps.slice(this.played, end < 0 ? steps.length : end);
    this.played += next.length;
    await this.others.play(...next.map(({ action }) => action));
  }

  // ── from screen to screen ──

  /** A cutscene is a move of its own. */
  watch({ cutscene = false, ...options } = {}) {
    return super.watch({ upTo: cutscene ? undefined : '.cinema', ...options });
  }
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
    if (!await this.find(`.talk[data-panel=${panel}]`).count()) await this.tap(this.stub(label), label);
  }
  async fileTab(label) {
    await this.section('卷宗', 'file');
    const tab = this.find('[role=tab]', { hasText: label });
    if (await tab.getAttribute('aria-selected') !== 'true') await this.tap(tab, 'a tab of the file');
  }
  async pickUp(evidenceId) {
    if (this.place.screen === 'file' && this.place.id === evidenceId) return;
    await this.fileTab('证物');
    await this.tap(this.find('.tag-wall .card').nth(indexOf(this.view.evidence, evidenceId)), 'a tag in the file');
    await this.find('.closeup').waitFor();
  }
  async openQuestion(deductionId) {
    if (this.place.screen !== 'board') await this.section('推理', 'board');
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

  /** One step of the route. */
  play(action) {
    return this.move(action.type, () => this[action.type](action), {
      name: nameOf(action),
      instead: () => this.context.request.post(`${base}/api/room/${this.view.roomId}/case`, { data: { requestId: randomUUID(), action } }),
    });
  }
  /** Does something the server has to hear of, and compares that with what was meant. Resolves when it has been watched. */
  async send(action, gesture) {
    const response = await this.request('case', gesture), { action: heard } = response.request().postDataJSON();
    if (keyOf(heard) !== keyOf(action)) throw new Error(`the page has sent "${nameOf(heard)}" instead`);
    const { outcome, view } = await response.json();
    this.know(view);
    await this.watch();
    return outcome;
  }

  // By the names they have in the contract.

  async begin(action) {
    await this.openBook(file.id);
    await this.write(this.find('.field-line'), '落款', '沈砚');
    await this.page.keyboard.press('Enter');
    return this.send(action, () => this.press(this.ink('开始'), '开始', { inSight: true }));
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
    await this.tap(this.find('.finding .text-button'), '记下');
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
    if (await claim.getAttribute('aria-pressed') !== 'true') await this.tap(claim, 'a statement');
    await this.draw(action.cardId);
    return this.send(action, () => this.tap(this.ink('当面对质'), '当面对质', { inSight: true }));
  }
  async link(action) {
    await this.openQuestion(action.deductionId);
    // What was tried before still lies there.
    const inSlots = await this.find('.slot[data-card]').evaluateAll(slots => slots.map(({ dataset }) => dataset.card));
    for (const id of inSlots.filter(card => !action.cardIds.includes(card))) await this.tap(this.find(`.slot[data-card="${id}"] .card`), 'a card in its slot');
    for (const id of action.cardIds.filter(card => !inSlots.includes(card))) await this.draw(id);
    return this.send(action, () => this.tap(this.ink('连起来'), '连起来', { inSight: true }));
  }
  async conclude(action) {
    await this.openQuestion(action.deductionId);
    const { options } = this.view.deductions[indexOf(this.view.deductions, action.deductionId)];
    return this.send(action, () => this.tap(this.find('.explanations .option').nth(indexOf(options, action.optionId)), 'an explanation'));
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
  async accuse(action) {
    const { suspects, methods, motives } = this.view.accusationForm;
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
  async refute(action) {
    await this.draw(action.cardId);
    return this.send(action, () => this.tap(this.ink('拍回去'), '拍回去', { inSight: true }));
  }

  // ── after the case ──

  /** Every page of the file, then the keepsake, then home, where the case has a rank now. */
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
    await this.leave(() => this.tap(this.stub('回首页'), '回首页'));
    await this.takeBook(file.id);
    await this.find(`.home-verdict [data-kind=rank-${this.view.epilogue.truth.score.rank}]`).waitFor();
  }
  async watchReplay() {
    await this.tap(this.find('.pace-key', { hasText: '快' }), '快');
    await this.find('.replay li[data-told]').nth(1).waitFor({ timeout: 30_000 });
    await this.tap(this.stub('暂停'), '暂停');
    await this.tap(this.find('.replay button').last(), 'an entry of the replay');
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
    await showSomething(player, evidence[0]);
    await askFreely(player);
  },
  async link(player, action) {
    const { proofs } = file.deductions[indexOf(file.deductions, action.deductionId)], { evidence, statements } = player.view;
    const wrong = [...evidence, ...statements].map(({ id }) => id).filter(id => !proofs.flat().includes(id));
    await player.openQuestion(action.deductionId);
    if (!player.byKeys) await handleCard(player);
    await player.link({ ...action, cardIds: [...wrong, ...action.cardIds].slice(0, action.cardIds.length) });
  },
  conclude: (player, action) => player.conclude({ ...action, optionId: file.deductions[indexOf(file.deductions, action.deductionId)].options.find(({ correct }) => !correct).id }),
  async act1(player) {
    await player.section('助手', 'help');
    await player.send({ type: 'hint' }, () => player.tap(player.find('.strip-flap').first(), 'the strip of the assistant'));
  },
  async accuse(player) {
    const { act } = player.view;
    await player.send({ type: 'withdraw' }, () => player.tap(player.find('.plate-key', { hasText: '回去再查' }), '回去再查'));
    await player.advance({ type: 'advance', from: `act${act}` });
  },
  async refute(player, action) {
    const { cardIds } = file.showdown.rounds[indexOf(file.showdown.rounds, action.roundId)];
    await player.refute({ ...action, cardId: player.view.evidence.find(({ id }) => !cardIds.includes(id)).id });
  },
};

/** In front of somebody: puts a thing on the table. If the case has no answer to it, the model makes one up. */
async function showSomething(player, { id }) {
  await player.panel('show', '出示');
  await player.draw(id);
  await player.send({ type: 'show', characterId: player.place.id, cardId: id }, () => player.tap(player.stub(/^给.看$/), '给他看'));
}

async function askFreely(player) {
  await player.tap(player.stub('自由提问'), '自由提问');
  await player.write(player.find('.talk-ask .field-line'), 'the line for a question', '昨晚你在哪里？');
  await player.request('ask', () => player.press(player.find('.field-submit'), '问'));
  await player.watch({ quiet: LOOK_MS * 2 });
  await player.press(player.find('.talk-ask > button'), '收起，不问了');
}

/** On the board: reads a card under a resting finger, then pulls it into a slot and puts it back. */
async function handleCard(player) {
  const card = player.find('.tray-cards .card').first(), reading = player.find('.question-reading');
  await player.hold(card, 'a card in the tray', reading);
  await reading.waitFor({ state: 'detached' });
  const from = await player.aim(card, 'a card in the tray'), to = await player.aim(player.find('.slot').first(), 'a slot', { family: '.question' });
  await player.drag([from.x, from.y], [to.x, to.y]);
  await player.tap(player.find('.slot[data-card] .card').first(), 'a card in its slot');
}

// ───────────────────────── what no case leads to ─────────────────────────

/** Every switch there and back again, every key of a row, every knob. */
async function trySettings(player) {
  const change = async (control, name, state) => {
    const before = await control.evaluate(state);
    await player.press(control, name);
    if (await control.evaluate(state) === before) await player.problem(`${name} does not change by a touch`);
  };
  for (const lever of await player.find('.settings .switch').all()) for (let times = 0; times < 2; times += 1) await change(lever, 'a switch in the settings', element => element.ariaChecked);
  for (const key of await player.find('.settings .key').all()) if (!await key.evaluate(element => element.control.checked)) await change(key, 'a key in the settings', element => element.control.checked);
  for (const knob of await player.find('.settings input[type=range]').all()) await change(knob, 'a knob in the settings', element => element.value);
}

/** Turns it with a finger, comes closer by touching it twice, and goes away again. */
async function handleThing(player) {
  const thing = player.find('.specimen-picture'), pose = () => thing.evaluate(({ style }) => style.transform);
  const { x, y } = await player.aim(player.find('.specimen'), 'a thing in the hand', { family: '.closeup' }), before = await pose();
  await player.drag([x, y], [x + 90, y + 30]);
  if (await pose() === before) await player.problem('a thing in the hand does not turn under a finger');
  for (const state of ['attached', 'detached']) {
    for (let times = 0; times < 2; times += 1) await player.page.touchscreen.tap(x, y);
    await player.page.locator('.closeup[data-near]').waitFor({ state, timeout: LOOK_MS * 4 }).catch(() => player.problem(`a thing in the hand does not come ${state === 'attached' ? 'closer' : 'back'} after two touches`));
    await sleep(LOOK_MS);
  }
}

/** Sends the address of a new room to somebody. */
async function invite(player) {
  await player.openBook(file.id);
  await player.press(player.find('.text-button', { hasText: '约人同查' }), '约人同查');
  const address = await player.find('.invite-address').textContent(), { host, pathname } = new URL(player.page.url());
  if (address !== host + pathname) await player.problem('the invitation leads somewhere else');
  await player.press(player.find('.lock-open'), '复制');
  await player.find('.remark', { hasText: '复制好了' }).waitFor({ timeout: LOOK_MS * 4 }).catch(() => player.problem('the address of the room cannot be copied'));
}

// ───────────────────────── the parts ─────────────────────────

const PARTS = {
  /** From the lamp to the rank on the front page. */
  async whole(player) {
    const start = Number(from ?? 1) - 1, taken = new Set();
    if (start > 0) {
      const room = await RemoteRoom.open(slot, file.id);
      await room.play(...steps.slice(0, start).map(({ action }) => action));
      await player.enterRoom(room);
    } else await player.lightLamp();
    for (const { action } of steps.slice(start)) {
      const kind = action.from ?? action.type, detour = !taken.has(kind) && DETOURS[kind];
      taken.add(kind);
      if (detour) await player.move(`detour: ${kind}`, () => detour(player, action), { name: `detour before ${nameOf(action)}` });
      await player.play(action);
    }
    await player.close();
  },

  /** Somebody innocent is accused, and the case is taken up again. */
  async wrong(player) {
    const room = await RemoteRoom.open(slot, file.id), { solution } = file, wrong = options => options.find(({ correct }) => !correct).id;
    await room.play(...steps.slice(0, steps.findIndex(({ action }) => action.type === 'accuse')).map(({ action }) => action));
    await player.enterRoom(room);
    const { act, accusationForm: { suspects } } = player.view;
    await player.accuse({ type: 'accuse', culpritId: suspects.find(({ id }) => id !== solution.culpritId).id, methodId: wrong(solution.methods), motiveId: wrong(solution.motives) });
    await player.send({ type: 'retry' }, () => player.tap(player.stub('回到现场'), '回到现场'));
    await player.enter(player.view.scenes[0].id);
    await player.advance({ type: 'advance', from: `act${act}` });
    await player.accuse({ type: 'accuse', culpritId: solution.culpritId, methodId: right(solution.methods), motiveId: right(solution.motives) });
    await player.find('.showdown').waitFor();
  },

  /** Every screen, loaded again. In the showdown the accused repeats what has to be disproved. */
  async reload(player) {
    await player.enterRoom(await player.joinOthers());
    await player.everyScreen(name => (name === 'showdown' ? player.page.reload().then(player.screens[name]) : player.loadAgain(name)));
  },

  /** The back key on every screen, and from the shelf back into the room. */
  async back(player) {
    const room = await player.joinOthers(), code = codeOf(room);
    await player.takeSeat(room);
    await player.lightLamp();
    await player.comeIn(code);
    await player.everyScreen(async name => { if (await player.goBack(name)) await player.comeIn(code); });
  },

  /** What no case leads to: the settings, the invitation, the record of somebody, a thing in the hand, a word of the assistant. */
  async aside(player) {
    const room = await player.joinOthers(), knob = player.find('button[aria-label=设置]');
    await player.lightLamp();
    await player.openAndClose('the settings on the front page', () => player.press(knob, '设置'));
    await player.press(knob, '设置');
    await trySettings(player);
    await player.press(player.find('.layer-head button'), '关闭');
    await invite(player);

    await player.enterRoom(room);
    await player.openAndClose('the settings', () => player.tap(knob, '设置'));
    await player.face(player.somebody);
    await player.openAndClose('the record of somebody', () => player.tap(player.find('.talk-head button'), '全部记录'));
    await player.pickUp(player.view.evidence.find(({ document }) => !document).id);
    await handleThing(player);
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

  /** The whole case without a finger: every control has to be reached by Tab, and the focus may never be lost. Not for WebKit, whose Tab leaves out the buttons. */
  keys: player => PARTS.whole(player),
};

await playAll(Detective, PARTS, { sizes: 'ipad-h,ipad-v,phone-v,phone-h', once: ['keys'] });
