// Plays the classic mode the way somebody does who sits down alone: from the shelf to the truth as one of the suspects, with
// a finger, in both browser engines, on an upright phone and a tablet on its side. The other characters are played by the
// server. Says the same things as play.mjs, and takes the same options: see robot.mjs.
//
//   node scripts/e2e/classic.mjs w13 [caseId] [--parts whole,quick,aside,reload,back,large,keys] [--from VOTING] …
//
// Most parts begin in rooms where others have already played for a while. A server that was started with MM_FAKE_LLM=reply
// MM_TABLE_PACE=0 gets them there in no time.
//
// The screens are read by order, role, name and data attribute, with the help of the view that the page itself has fetched.

import fs from 'node:fs';
import path from 'node:path';

import { toScenario } from '../../lib/case-engine/classic-adapter.ts';
import { wordless } from '../../lib/cases/wordless.ts';
import { cluesOf, secretsOf } from '../../lib/client/classic/clues.ts';
import { PHASES, phaseName } from '../../lib/phases.ts';
import { miniAssets, miniCase } from '../../tests/fixtures/mini-case.ts';
import { RemoteRoom } from '../dev/room.ts';
import { LOOK_MS, PATIENCE_MS, Player, base, codeOf, file, from, playAll, slot, sleep, until } from './robot.mjs';

/** What plays on top of a screen, topmost first, and what a person touches to get on. */
const INTERLUDES = [
  // What goes by itself: its title as well, unless somebody is in a hurry.
  ...['[role=status][aria-label=正在翻开这一局]', '.cinema:has(> .cinema-title:not([data-over]))', '.cinema[data-leaving]'].map(scene => [scene]),
  ['.cinema', '.cinema-next', '.cinema'],
  ['section[aria-label=揭晓]', '.cinema-next'],
];

/** What has to be on the screen as often as in the view: its home, one of it, and all of them. */
const LISTS = [
  ['[role=group]:is([aria-label=这一局的角色], [aria-label=在座的人]):has(button)', 'button', ({ scenario }) => scenario.characters],
  ['[role=group][aria-label=指认谁]', 'button', ({ scenario, room }) => room.runoff ?? scenario.characters],
  ['.classic-line-up', 'button', ({ scenario, you }) => scenario.characters.filter(({ id }) => id !== you.assignedCharacterId)],
  ['.classic-places', 'button', ({ scenario }) => scenario.locations],
  ['.classic-file-page:has(.classic-clue-wall)', 'button', cluesOf],
  ['.classic-people', '.classic-person', ({ scenario }) => scenario.characters],
  ['.classic-events', ':scope > li', ({ scenario }) => scenario.timeline],
  ['.classic-agenda-phases', 'li', ({ room }) => room.phaseSequence.filter(phase => phase !== 'LOBBY')],
  ['[role=dialog] .tray[data-dealt]', '.card', secretsOf],
  // Not while somebody speaks: the page is ahead of the view then.
  ['[aria-label=圆桌] .classic-transcript:not(:has(.classic-flame))', ':scope > li', ({ room }) => room.groupChatHistory],
  ['.classic-scores', ':scope > li', ({ reveal }) => reveal?.scoreboard],
];

/** The key of the navigation that leads to where a phase takes place. Most take place at the table. */
const HOMES = { READING: '剧本', INVESTIGATION_1: '搜证', INVESTIGATION_2: '搜证', VOTING: '投票', REVEAL: '真相' };
/** So long everybody may take to answer: the slow model needs seconds for every one of them. */
const CONVERSATION_MS = 60_000;

/** Somebody who sits down alone and plays one of the suspects. */
class Guest extends Player {
  interludes = INTERLUDES;
  lists = LISTS;
  signs = ':is(.sheet, .classic-line-up, .layer-panel)';
  screens = {
    home: () => this.goHome(),
    invitation: () => this.press(this.find('button[aria-label*=请人入局]'), 'the code of the room'),
    'open script': async () => { await this.goHome(); await this.press(this.brass('摊开读'), '摊开读'); },
    place: async () => { await this.goHome(); await this.openPlace(0); },
    table: () => this.section('圆桌'),
    'line-up': () => this.section('私谈'),
    person: () => this.face(this.others[0]),
    clues: () => this.fileTab('线索'),
    clue: async () => { await this.fileTab('线索'); await this.tap(this.find('.classic-laid-out').first(), 'a tag in the file'); },
    people: () => this.fileTab('人物'),
    timeline: () => this.fileTab('时间线'),
    story: () => this.fileTab('案情'),
    script: () => this.section('剧本'),
    present: async () => { await this.section('圆桌'); await this.tap(this.stub('出示线索'), '出示线索'); },
    agenda: async () => { await this.closeLayer(); await this.tap(this.plateKey, 'the phase on the plate'); },
    settings: async () => { await this.closeLayer(); await this.tap(this.find('button[aria-label=设置]'), '设置'); },
  };

  get phase() {
    return this.view.room.currentPhase;
  }
  get next() {
    const { phaseSequence } = this.view.room;
    return phaseSequence[phaseSequence.indexOf(this.phase) + 1];
  }
  /** Everybody but the one this player is. */
  get others() {
    const { scenario, you } = this.view;
    return scenario.characters.filter(({ id }) => id !== you.assignedCharacterId);
  }
  /** On the plate: opens the agenda. */
  get plateKey() {
    return this.find('.classic-phase-key');
  }
  brass(label) {
    return this.find('.brass-button', { hasText: label });
  }

  /** Straight to the server, with the seat of this browser. */
  post(route, data = {}) {
    return this.context.request.post(`${base}/api/room/${this.view.room.id}/${route}`, { data });
  }

  /** Does something the server has to hear of, and waits until the page has seen what has come of it. */
  async send(route, gesture, patience) {
    const { rev } = this.view.room, response = await this.request(route, gesture, patience);
    if (!response.ok()) throw new Error(`the server has refused to ${route}`);
    const answer = await response.json(), view = answer.view ?? answer;
    // The others talk meanwhile, and that is news as well. A step of the game comes back with the view it has led to.
    await until(() => this.view.room.rev >= (view.room?.rev ?? rev + 1), 'the news');
    return answer;
  }

  // ── from the shelf to the scripts ──

  /** `quick`: the short game, agreed upon in the rules. */
  async openRoom({ quick = false } = {}) {
    const isBrought = file === miniCase;
    await this.openBook(isBrought ? this.cases.find(({ isTutorial }) => !isTutorial).id : file.id);
    const [, classic] = await this.find('[role=radiogroup][aria-label=怎么玩] [role=radio]').all();
    await this.press(classic, 'the ticket 入局', { inSight: true });
    if (quick || isBrought) await this.press(this.find('.text-button', { hasText: '改规矩' }), '改规矩', { inSight: true });
    if (quick) await this.agreeOnShort();
    if (isBrought) await this.bringAlong(scenarioOf(file));
    if (quick || isBrought) await this.closeLayer();
    await this.write(this.find('.field-line'), '落款', '沈砚');
    await this.page.keyboard.press('Enter');
    await this.request('room', () => this.press(this.ink('开始'), '开始', { inSight: true }));
    await until(() => this.view, 'the room');
    await this.watch();
  }
  async agreeOnShort() {
    const short = this.find('[role=radio]', { hasText: '快速局' }), byClock = this.find('[role=checkbox]', { hasText: '到点自动往下走' });
    for (const tick of [short, byClock, byClock]) {
      const before = await tick.getAttribute('aria-checked');
      await this.press(tick, 'a box in the rules');
      if (await tick.getAttribute('aria-checked') === before) await this.problem('a box in the rules cannot be ticked');
    }
  }
  /** The development case is a tutorial, and those are not played as a suspect. It comes as somebody's own script. */
  async bringAlong(scenario) {
    const asked = this.page.waitForEvent('filechooser', { timeout: PATIENCE_MS });
    asked.catch(() => {});
    await this.press(this.find('.text-button', { hasText: '从文件里选' }), '从文件里选');
    await (await asked).setFiles({ name: 'script.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(scenario)) });
    await this.find('.text-button', { hasText: '换回本案' }).waitFor();
  }

  /** Who takes part, and how to call others to the table. */
  async lookAround() {
    const [somebody] = this.view.scenario.characters, words = this.find('.classic-lobby-person');
    await this.pointAt(somebody);
    await words.waitFor();
    await this.expectInSight(words, 'what there is to know about somebody');
    await this.screens.invitation();
    await this.snap('invitation');
    await this.closeLayer();
  }
  /** Hands out the scripts. */
  async begin() {
    await this.send('start', () => this.press(this.ink('发剧本'), '发剧本', { inSight: true }));
    await this.seeCard();
  }

  // ── from screen to screen ──

  /** At somebody in the picture. `what` a screen reader says before the name. */
  pointAt({ name }, what = '') {
    // A finger may also land on the picture itself, which knows who stands there.
    return this.tap(this.find(`button[aria-label=${JSON.stringify(what + name)}]`), 'somebody in the picture', { family: '[role=group]' });
  }
  async section(label) {
    await this.closeLayer();
    const key = this.find('nav button', { hasText: label }), current = this.find('nav button[aria-current=page]', { hasText: label });
    if (await current.count() && !this.place.id) return;
    await this.tap(key, label);
    await current.waitFor();
    await until(() => !this.place.id, label);
  }
  async goHome() {
    if (this.phase !== 'LOBBY') await this.section(HOMES[this.phase] ?? '圆桌');
  }
  async fileTab(label) {
    await this.section('案卷');
    await this.openTab(label);
  }
  async openTab(label) {
    const tab = this.find('[role=tab]', { hasText: label });
    if (await tab.getAttribute('aria-selected') !== 'true') await this.tap(tab, `the tab ${label}`);
    await this.find('[role=tab][aria-selected=true]', { hasText: label }).waitFor();
  }
  async face({ id, name }) {
    if (this.isAt('person', id)) return;
    await this.section('私谈');
    await this.tap(this.withText('.classic-line-up button', name), 'somebody in the line-up');
    await until(() => this.isAt('person', id), 'the talk in private');
  }
  async openPlace(at) {
    await this.tap(this.find('.classic-places button').nth(at), 'a place to search');
    await until(() => this.isAt('scene', this.view.scenario.locations[at].id), 'the place');
  }

  // ── the turns ──

  /** What is announced when a phase begins. */
  async seeCard() {
    const card = this.phase === 'REVEAL' ? '揭晓' : phaseName(this.phase, this.view.room.phaseSequence);
    await this.find(`section[aria-label=${card}]`).waitFor();
    await this.watch();
  }
  /** What the host does: holds down the key that leads everybody on. `byPlate`: to where it lies there are two ways. */
  async advance({ byPlate = false } = {}) {
    const { phase } = this, { enter } = PHASES[this.next];
    await this.goHome();
    // The script and the accusation have it on the page itself.
    if (phase !== 'READING' && phase !== 'VOTING') {
      if (byPlate) await this.screens.agenda();
      else await this.tap(this.stub(enter), 'the stub for the next phase', { inSight: true });
    }
    await this.send('advance', sent => this.hold(this.ink(enter), 'the key to the next phase', sent, { inSight: true }));
    if (this.phase !== phase) await this.seeCard();
  }

  /** Under the finger at first, for as long as that rests there. Then laid open, and every chapter to its end. */
  async readScript() {
    const cover = this.page.locator('.classic-script-cover'), page = this.page.locator('[aria-label=我的剧本] .sheet-body');
    const where = () => page.evaluate(({ scrollTop, scrollHeight, clientHeight }) => ({ top: scrollTop, spare: scrollHeight - clientHeight }));
    const meanwhile = async ([x, y]) => {
      const { spare } = await where();
      for (let px = 0; px <= 150; px += 15) await this.finger.move([x, y - px]);
      await sleep(LOOK_MS);
      await this.snap('script under a finger');
      if (spare > 30 && !(await where()).top) await this.problem('the script does not move with the finger that holds it open');
    };
    await this.hold(cover, 'the cover of the script', this.page.locator('.classic-script-cover[data-open=held]'), { meanwhile });
    // A keyboard holds nothing down: it stays open.
    if (!this.byKeys) {
      await this.page.locator('.classic-script-cover:not([data-open])').waitFor();
      await this.screens['open script']();
    }
    for (const chapter of await this.find('[role=tab]').allTextContents()) {
      await this.openTab(chapter);
      await this.readOn('.classic-chapter > :last-child', 'the end of a chapter');
      await this.snap(`script ${chapter}`);
    }
    await this.tap(this.brass('合上'), '合上');
  }
  /** Swipes down to the end of a page. */
  async readOn(end, name) {
    await this.reveal(this.find(end).last(), name);
    await this.survey();
  }

  /** Says something to everybody, and hears what they answer. */
  async say(words) {
    await this.section('圆桌');
    await this.writeDown(words);
    await this.send('group-chat', () => this.press(this.find('.field-submit'), '说'), CONVERSATION_MS);
    await this.expectAnswer();
  }
  async whisper(person, words) {
    await this.face(person);
    await this.writeDown(words);
    await this.send('private-chat', () => this.press(this.find('.field-submit'), '说'), CONVERSATION_MS);
    await this.expectAnswer();
  }
  async writeDown(words) {
    const line = this.find('.field-line');
    // Where there is no height to spare, the line is folded away.
    if (!await line.count()) await this.tap(this.stub('发言'), '发言', { inSight: true });
    await this.write(line, 'the line to write on', words);
  }
  /** Somebody else has the last word, and nobody should have to look for the end of it. */
  async expectAnswer() {
    const last = this.find('.classic-transcript > li').last();
    await until(async () => !await this.find('.classic-flame').count() && await last.getAttribute('data-mine') === null, 'an answer', CONVERSATION_MS);
    await this.expectEnd('the last line of a conversation');
  }
  /** The page follows what is said, unless somebody goes back in it. The keyboard does that on its way to a stub. */
  async expectEnd(name) {
    if (!this.byKeys) await this.expectInSight(this.find('.classic-transcript > li').last(), name);
  }
  /** Gives the word to those nobody plays, which is only possible after a while without a word. */
  async askTheQuiet() {
    await this.section('圆桌');
    const stub = this.stub('请人开口'), lines = this.find('.classic-transcript > li');
    await until(async () => await stub.getAttribute('aria-disabled') === null, 'the time to ask', CONVERSATION_MS);
    const said = await lines.count();
    await this.request('group-chat', () => this.tap(stub, '请人开口'), CONVERSATION_MS);
    await until(async () => await lines.count() > said, 'somebody who speaks up', CONVERSATION_MS);
    await this.expectAnswer();
  }

  /** Searches one place after the other, as often as the round allows. */
  async searchAll() {
    const { investigationBudget } = this.view.room;
    for (let at = 0; at < Math.min(investigationBudget, this.view.scenario.locations.length); at += 1) {
      const { id } = this.view.scenario.locations[at];
      await this.move('investigate', () => this.search(at), { name: `investigate ${id}`, instead: () => this.post('investigate', { locationId: id }) });
    }
  }
  async search(at) {
    await this.goHome();
    await this.openPlace(at);
    const { result } = await this.send('investigate', () => this.tap(this.ink('搜这里'), '搜这里', { inSight: true }));
    for (let left = result.newlyFound.length - 1; left >= 0; left -= 1) {
      const away = this.stub(left ? `还有 ${left} 件` : '收进案卷');
      await away.waitFor();
      await this.snap('a find');
      await this.tap(away, 'the stub that puts a find away', { inSight: true });
    }
    await this.stub('换个地方').waitFor();
  }

  /** Lays something on the table that only this player knows: out of the hand, or as it lies in the file. */
  async present({ fromFile = false } = {}) {
    const [{ id }] = secretsOf(this.view);
    if (fromFile) await this.screens.clue();
    else {
      await this.screens.present();
      const card = this.find(`[role=dialog] [data-card="${id}"]`);
      // A single one is drawn already.
      if (await card.getAttribute('data-selected') === null) await this.tap(card, 'a card in the hand');
    }
    await this.send('present-clue', () => this.tap(this.find('[role=dialog] .ink-button'), '放到桌上', { inSight: true }));
    await until(() => !this.place.layers.length, 'the table');
    await this.page.locator('.layer').waitFor({ state: 'detached' });
    await this.expectEnd('what has just been laid on the table');
  }

  /** Points at one, changes its mind and points at somebody else. After a tie once is enough. */
  async vote() {
    const { runoff } = this.view.room, [first, second] = this.others.filter(({ id }) => !runoff || runoff.includes(id));
    await this.goHome();
    await this.accuse(first, '按住，投出');
    if (!runoff) await this.accuse(second, '改投');
  }
  async accuse(person, label) {
    await this.pointAt(person, '指认');
    const { youVotedFor } = await this.send('vote', sent => this.hold(this.ink(label), label, sent, { inSight: true }));
    if (youVotedFor !== person.id) await this.problem('the vote is for somebody else than the one in the picture');
    await this.find('.stamp[data-kind=recorded]').waitFor();
  }

  /** Everything that lies open in the end, then home, and back to it once more. */
  async close() {
    for (const tab of await this.find('[role=tab]').allTextContents()) {
      await this.openTab(tab);
      await this.readOn('.classic-results > * > :last-child', 'the end of the results');
      await this.snap(`end ${tab}`);
    }
    await this.pointAt(this.others[0], '看剧本：');
    await until(() => this.place.id === this.others[0].id, 'the script of somebody else');
    await this.readOn('.classic-chapter > :last-child', 'the end of a script');
    await this.section('圆桌');
    await this.section('真相');
    const { code } = this.view.room;
    await this.leave(() => this.tap(this.stub('回首页'), '回首页'));
    const game = this.cases.flatMap(({ games = [] }) => games).find(entry => entry.code === code);
    if (!game?.finished) await this.problem('the shelf does not know that the game is over');
    await this.comeIn(code);
    await this.find('[aria-label=真相揭晓]').waitFor();
  }
}

/** What a player does in a phase before it goes on. */
const TURNS = {
  async READING(player) {
    await player.move('read', () => player.readScript());
  },
  async INTRO(player) {
    await player.move('say', () => player.say('各位好，我先说。'));
  },
  async DISCUSSION_1(player) {
    const [somebody] = player.others;
    await player.move('say', () => player.say(`${somebody.name}，昨晚十点以后你在哪里？`));
    await player.move('whisper', () => player.whisper(somebody, '这里没有别人，你说实话。'));
    await player.move('look around', () => player.everyScreen(() => {}, ['people', 'timeline', 'story', 'script', 'line-up', 'agenda']));
    await player.move('come back', () => player.comeBack({ byCode: true }));
  },
  INVESTIGATION_1: player => player.searchAll(),
  async DISCUSSION_2(player) {
    if (secretsOf(player.view).length) await player.move('present', () => player.present());
    await player.move('ask the quiet', () => player.askTheQuiet());
  },
  INVESTIGATION_2: player => player.searchAll(),
  async FINAL_DISCUSSION(player) {
    if (secretsOf(player.view).length) await player.move('present', () => player.present({ fromFile: true }));
    await player.move('say', () => player.say('线索都在桌上了，各位怎么看？'));
  },
  async VOTING(player) {
    await player.move('vote', () => player.vote(), { instead: () => player.post('vote', { accusedCharacterId: player.others[1].id }) });
  },
};

/** From wherever the game stands to the truth. */
async function playOn(player) {
  // A tie comes back to the same phase, but only once.
  for (let turns = 1; player.phase !== 'REVEAL'; turns += 1) {
    const expectedPhase = player.phase;
    await TURNS[expectedPhase](player);
    // `force`: with the votes that are there.
    await player.move('advance', () => player.advance({ byPlate: turns % 2 === 0 }), { name: `advance from ${expectedPhase}`, instead: () => player.post('advance', { expectedPhase, force: true }) });
  }
}

/** The case with roles instead of a detective. A real one without its words, the development case as somebody's own script. */
function scenarioOf(original) {
  if (original === miniCase) return { ...toScenario(original, miniAssets), id: 'brought-along' };
  return toScenario(wordless(original), JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../data/assets', `${original.id}.json`), 'utf8')));
}

/** The room of somebody who has played up to this phase. */
async function roomAt(phase) {
  const room = await RemoteRoom.openClassic(slot, scenarioOf(file));
  await room.playClassic(phase);
  return room;
}

/** Where something else is on the screen, and what there is to open. */
const SCREENS = {
  LOBBY: ['home', 'invitation'],
  READING: ['home', 'open script'],
  DISCUSSION_2: ['table', 'line-up', 'person', 'clues', 'clue', 'people', 'timeline', 'story', 'script', 'present', 'agenda', 'settings'],
  INVESTIGATION_2: ['home', 'place'],
  VOTING: ['home'],
  REVEAL: ['home', 'script'],
};
/** All of them, one phase after the other, and `look` on each. */
async function everyPhase(player, look) {
  for (const [phase, names] of Object.entries(SCREENS)) {
    await player.enterRoom(await roomAt(phase));
    await player.everyScreen(look, names);
  }
}

const PARTS = {
  /** From the lamp on the front page to the truth, and back to the shelf. */
  async whole(player, options) {
    if (from) await player.enterRoom(await roomAt(from));
    else {
      await player.lightLamp();
      await player.move('open', () => player.openRoom(options));
      await player.move('look around', () => player.lookAround());
      await player.move('start', () => player.begin(), { instead: () => player.post('start') });
    }
    await playOn(player);
    await player.move('close', () => player.close());
  },

  /** The same with the rules of a short game. */
  quick: player => PARTS.whole(player, { quick: true }),

  /** The same without a finger: every control has to be reached by Tab, and the focus may never be lost. */
  keys: player => PARTS.whole(player),

  /** Every layer, and every way out of it. */
  async aside(player) {
    const layers = { LOBBY: ['invitation', 'settings'], DISCUSSION_2: ['agenda', 'settings', 'clue', 'present'] };
    for (const [phase, names] of Object.entries(layers)) {
      await player.enterRoom(await roomAt(phase));
      for (const name of names) await player.openAndClose(name, player.screens[name]);
    }
  },

  /** Loads every screen again. */
  reload: player => everyPhase(player, name => player.loadAgain(name)),

  /** The back key on every screen, and from the shelf back into the room. */
  async back(player) {
    for (const [phase, names] of Object.entries(SCREENS)) {
      const room = await roomAt(phase), code = codeOf(room);
      await player.takeSeat(room);
      await player.lightLamp();
      await player.comeIn(code);
      await player.everyScreen(async name => { if (await player.goBack(name)) await player.comeIn(code); }, names);
    }
  },

  /** Every screen in the largest type, with nothing moving, and with the device turned on its side and back. */
  async large(player) {
    await player.context.addInitScript(() => localStorage.setItem('mm:settings', JSON.stringify({ fontScale: 1.3, reduceMotion: true })));
    await everyPhase(player, () => player.turnTwice());
  },
};

await playAll(Guest, PARTS, { sizes: 'ipad-tab,iphone-tab', once: ['quick', 'keys'] });
