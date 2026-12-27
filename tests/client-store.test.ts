// lib/client/case-store.ts: what a tap turns into, and what reaches the screens. The server is played by the engine.
// Run: node --experimental-strip-types tests/client-store.test.ts

import { FakeEventSource, latest, pass, requests, sentTo, settle } from './client-browser.ts';

import type { ActionOutcome, ActionResponse, CaseAction, CaseRequest, CaseView } from '@/types/case';

import { act, askFreely, connect, disconnect, useCaseStore } from '../lib/client/case-store.ts';
import { clearNotices, notify, useNews, useNotice } from '../lib/client/feed.ts';
import { hold, present, useMoment } from '../lib/client/moments.ts';
import { keepRecord } from '../lib/client/records.ts';
import { check, finish } from './support/check.ts';
import { ACT1, ACT2, Game, RIGHT, WIN, ask, inspect, meet, start, visit } from './support/game.ts';

/** What the server keeps of a room: the game, its revision and the replies it has given. */
class Server {
  readonly game = new Game();
  readonly roomId: string;
  private rev = 1;
  private readonly replies = new Map<string, ActionOutcome>();
  constructor(roomId: string, ...played: CaseAction[]) {
    this.roomId = roomId;
    this.game.all(...played);
  }
  view(): CaseView {
    const detectives = [
      { publicId: 'p1', name: '沈砚', isHost: true, isSelf: true, connected: true },
      { publicId: 'p2', name: '顾平', isHost: false, isSelf: false, connected: true },
    ];
    return { ...this.game.view(), roomId: this.roomId, rev: this.rev, detectives };
  }
  /** Somebody else does something. */
  teammate(action: CaseAction): void {
    const known = this.game.state.log.length;
    this.game.do(action);
    for (const entry of this.game.state.log.slice(known)) entry.byPublicId = 'p2';
    this.rev += 1;
  }
  reply(body: unknown): ActionResponse {
    const { requestId, action } = body as CaseRequest;
    const outcome = this.replies.get(requestId) ?? this.game.do(action);
    if (!this.replies.has(requestId)) this.rev += 1;
    this.replies.set(requestId, outcome);
    return { outcome, view: this.view() };
  }
}

const shown = () => useCaseStore.getState();
const actionsSent = () => sentTo('/case').map(({ body }) => body as CaseRequest);
/** The server answers the newest action. */
const answerAction = (server: Server) => latest('/case').answer(server.reply(latest('/case').body));
const answerState = (server: Server) => latest('/state').answer(server.view());

async function enter(server: Server): Promise<void> {
  requests.length = 0;
  connect(server.roomId);
  await answerState(server);
}
/** The page hears that something has changed, and fetches it. */
async function hear(server: Server): Promise<void> {
  FakeEventSource.current.say({ type: 'case_changed', rev: server.view().rev });
  await pass(200);
  await answerState(server);
}
/** Ends whatever is playing, and says what it was. */
async function playAll(): Promise<string> {
  const kinds: string[] = [];
  await settle();
  for (let { moment, done } = useMoment.getState(); moment; { moment, done } = useMoment.getState()) {
    kinds.push(moment.kind);
    done();
    await settle();
  }
  return kinds.join();
}

console.log('views');
{
  const server = new Server('r1', ...start);
  connect('r1');
  check('loading at first', shown().connection === 'loading' && shown().view === null);
  await answerState(server);
  check('then ready', shown().connection === 'ready' && shown().view?.stage === 'act1');
  check('coming in plays nothing and tells nothing', useMoment.getState().moment === null && useNews.getState().news === null);

  const old = server.view();
  const visiting = act(visit('sc_1'));
  await answerAction(server);
  const outcome = await visiting;
  check('an action brings its outcome and the new view', outcome?.result === 'ok' && shown().view?.scenes[0].visited === true);
  const refresh = act(meet('nobody'));
  await latest('/case').answer({ code: 'not_available', error: '找不到这个人。' }, 409);
  await refresh;
  await latest('/state').answer(old);
  check('an older view is dropped', shown().view?.rev === 2);
}

console.log('taps');
{
  const server = new Server('r1', ...start, visit('sc_1'));
  await enter(server);
  const first = act(inspect('hs_101'));
  const second = act({ hotspotId: 'hs_101', type: 'inspect' });
  const other = act(inspect('hs_102'));
  check('two different taps are two requests, a double tap is one', actionsSent().map(({ action }) => JSON.stringify(action)).join() === [inspect('hs_101'), inspect('hs_102')].map(action => JSON.stringify(action)).join());
  check('both are pending', shown().pending.length === 2);
  check('the double tap comes to nothing', await second === null);
  await answerAction(server);
  await sentTo('/case')[0].answer(server.reply(sentTo('/case')[0].body));
  check('each gets its own outcome', (await other)?.result === 'ok' && (await first)?.gained[0]?.id === 'ev_01', JSON.stringify(await first));
  check('nothing is pending any more', shown().pending.length === 0);
  check('nor is the player told about it as news', useNews.getState().news === null);
  check('a late second tap is caught as well', await act(inspect('hs_102')) === null && actionsSent().length === 2);
  await pass(600);
  void act(inspect('hs_102'));
  check('a later one is meant', actionsSent().length === 3);
}

console.log('lost replies');
{
  const server = new Server('r1', ...start, visit('sc_1'));
  await enter(server);
  const inspecting = act(inspect('hs_101'));
  // The server has done it, but its reply never arrives.
  server.reply(latest('/case').body);
  await latest('/case').lose();
  check('the state is asked for as well', sentTo('/state').length === 2);
  await answerState(server);
  await pass(600);
  check('sent again', actionsSent().length === 2 && shown().pending.length === 1);
  await answerAction(server);
  check('under the same id, for the same outcome', actionsSent()[0].requestId === actionsSent()[1].requestId && (await inspecting)?.gained[0]?.id === 'ev_01');

  const hint = act({ type: 'hint' });
  await pass(19_900);
  check('a slow line gets twenty seconds', !latest('/case').aborted());
  await pass(200);
  check('no answer until then is a lost reply', latest('/case').aborted());
  await pass(600);
  await pass(8100);
  check('a repeat gets eight', actionsSent().length === 4 && latest('/case').aborted());
  await pass(1600);
  await latest('/case').lose();
  check('after three attempts the player is told', await hint === null && useNotice.getState().notice?.text === '网络不通。连上之后再试一次。' && actionsSent().length === 5);
}
{
  const server = new Server('r1', ...start, visit('sc_1'));
  await enter(server);
  /** The server does it every time, and nobody hears of it. */
  const giveUp = async (action: CaseAction) => {
    const acting = act(action);
    for (const pause of [600, 1600, 0]) {
      server.reply(latest('/case').body);
      await latest('/case').lose();
      await pass(pause);
    }
    await acting;
    return actionsSent().at(-1)!.requestId;
  };
  const hint: CaseAction = { type: 'hint' };
  const givenUp = await giveUp(hint);
  const again = act(hint);
  check('trying again by hand keeps the id', actionsSent().at(-1)?.requestId === givenUp);
  await answerAction(server);
  check('and brings what was paid for', (await again)?.effect === 'hint');

  const lost = await giveUp(hint);
  const inspecting = act(inspect('hs_101'));
  await answerAction(server);
  await inspecting;
  void act(hint);
  check('after anything else it is a new request', actionsSent().at(-1)?.requestId !== lost);
}

console.log('replies that are overtaken');
{
  const server = new Server('r1', ...start, visit('sc_1'));
  await enter(server);
  const inspecting = act(inspect('hs_101'));
  server.reply(latest('/case').body);
  server.teammate(inspect('hs_102'));
  await hear(server);
  check('until an action is answered, nothing that comes in gives away what became of it', shown().view?.rev === 1 && useNews.getState().news === null);
  await answerAction(server);
  const outcome = await inspecting;
  check('then everything is there', outcome?.gained[0]?.id === 'ev_01' && shown().view?.evidence.length === 2 && useNews.getState().news === null);
  void present(outcome);
  await playAll();
  await pass(500);
  check('and what the others did is told when that has been played', useNews.getState().news !== null);
  clearNotices();

  const visiting = act(visit('sc_2'));
  const reply = server.reply(latest('/case').body);
  server.teammate(meet('ch_a'));
  await hear(server);
  await latest('/case').answer(reply);
  await visiting;
  check('a reply that is older than the news does not take it back', shown().view?.rev === server.view().rev);

  const failing = act(meet('nobody'));
  server.teammate(meet('ch_b'));
  await hear(server);
  await latest('/case').answer({ code: 'not_available', error: '找不到这个人。' }, 409);
  await failing;
  check('nothing is held back after a refusal', shown().view?.rev === server.view().rev);

  const asking = askFreely({ characterId: 'ch_a', text: '昨晚睡得好吗？' }, () => {});
  server.teammate(ask('tp_01'));
  await hear(server);
  check('an answer that nobody can foresee holds nothing back', shown().view?.rev === server.view().rev);
  await latest('/case/ask').answer({ code: 'wrong_stage', error: '现在不是调查的时候。' }, 409);
  await asking;
}
{
  const server = new Server('r1', ...ACT1, ...ACT2, RIGHT);
  await enter(server);
  const refuting = act({ type: 'refute', roundId: 'sd_1', cardId: 'ev_01' });
  server.reply(latest('/case').body);
  await latest('/case').lose();
  await answerState(server);
  check('a mistake in the duel is not counted before it is seen', shown().view?.showdown?.misses === 0);
  await pass(600);
  await answerAction(server);
  check('and then once', (await refuting)?.result === 'miss' && shown().view?.showdown?.misses === 1 && useMoment.getState().unheard);
}

console.log('refusals');
{
  const server = new Server('r1', ...start);
  await enter(server);
  const states = sentTo('/state').length;
  const refused = act({ type: 'advance', from: 'act1' });
  await latest('/case').answer({ code: 'gate_closed', error: '线索还不够，先别急着往下走。' }, 409);
  check('no outcome, and the reason on screen', await refused === null && useNotice.getState().notice?.text === '线索还不够，先别急着往下走。');
  check('the screen catches up', sentTo('/state').length === states + 1 && actionsSent().length === 1);
}

console.log('changing rooms');
{
  const one = new Server('r1', ...start);
  const two = new Server('r2', { type: 'begin' });
  await enter(one);
  const acting = act(visit('sc_1'));
  const late = latest('/case');
  await enter(two);
  await late.answer(one.reply(late.body));
  check('a late reply stays out of the new room', await acting === null && shown().view?.roomId === 'r2' && shown().view?.stage === 'prologue');
  check('and out of the pending list', shown().pending.length === 0);
  disconnect();
  check('leaving empties everything', shown().view === null && shown().connection === 'loading');
  check('without a room nothing is sent', await act(visit('sc_1')) === null && sentTo('/case').length === 0);
}
{
  const one = new Server('r1', ...ACT1);
  const two = new Server('r2', ...start);
  await enter(one);
  one.teammate({ type: 'advance', from: 'act1' });
  await hear(one);
  const { moment } = useMoment.getState();
  await enter(two);
  if (moment?.kind === 'stage') moment.swap();
  check('a curtain that is still falling changes nothing in the new room', moment?.kind === 'stage' && shown().view?.roomId === 'r2');
}

console.log('stages');
{
  const server = new Server('r1', ...start);
  await enter(server);
  server.game.all(...ACT1.slice(start.length));
  server.teammate({ type: 'advance', from: 'act1' });
  const looking = act(meet('nobody'));
  await latest('/case').answer({ code: 'wrong_stage', error: '现在不是调查的时候。' }, 409);
  await looking;
  await answerState(server);
  const { moment, done } = useMoment.getState();
  check('a teammate moves the case on: one moment, from where the screen is', moment?.kind === 'stage' && moment.from === 'act1' && moment.to === 'interlude');
  check('the screen stays on the old stage until it is played', shown().view?.stage === 'act1');
  if (moment?.kind === 'stage') moment.swap();
  check('it changes behind the curtain', shown().view?.stage === 'interlude' && shown().view?.cutscene !== undefined);
  done();
  check('and only once', useMoment.getState().moment === null);

  const advancing = act({ type: 'advance', from: 'interlude' });
  await answerAction(server);
  const outcome = await advancing;
  check('an own step is played the same way', useMoment.getState().moment?.kind === 'stage' && shown().view?.stage === 'interlude');
  void present(outcome);
  check('and not a second time with its outcome', (await playAll()).split(',').filter(kind => kind === 'stage').length === 1 && shown().view?.stage === 'act2');

  const slow = act({ type: 'hint' });
  server.game.all(...ACT2.slice(2, -1));
  server.teammate({ type: 'advance', from: 'act2' });
  await latest('/case').lose();
  await answerState(server);
  check('nothing changes while an own action is under way', useMoment.getState().moment === null && shown().view?.stage === 'act2');
  await pass(600);
  await latest('/case').answer({ code: 'wrong_stage', error: '现在不是调查的时候。' }, 409);
  await slow;
  check('but right after', await playAll() === 'stage' && shown().view?.stage === 'accusation');

  const accusing = act(RIGHT);
  await answerAction(server);
  void present(await accusing);
  check('the opponent speaks after the curtain', (await playAll()).startsWith('stage,lines'));
  await pass(600);
  const refuting = act(WIN[1]);
  await answerAction(server);
  const won = await refuting;
  check('the next round may not start before the last words of this one', useMoment.getState().unheard && shown().view?.showdown?.round === 2);
  void present(won);
  check('which are played now', await playAll() === 'lines,effect' && !useMoment.getState().unheard);
  await pass(600);
  const last = act(WIN[2]);
  await answerAction(server);
  const ending = await last;
  check('the ending waits for the last words', useMoment.getState().moment === null && shown().view?.stage === 'showdown');
  check('the rank is noted at once', keepRecord('mini-case') === 'S');
  void present(ending);
  check('and follows them', await playAll() === 'lines,effect,ending' && shown().view?.epilogue?.ending === 'perfect');

  await enter(server);
  check('coming back plays nothing again', useMoment.getState().moment === null && shown().view?.stage === 'epilogue');
}

{
  const server = new Server('r1', ...ACT1);
  await enter(server);
  server.teammate({ type: 'advance', from: 'act1' });
  await hear(server);
  server.teammate({ type: 'advance', from: 'interlude' });
  await hear(server);
  const { moment } = useMoment.getState();
  if (moment?.kind === 'stage') moment.swap();
  check('a room that is two stages ahead shows the first one first', shown().view?.stage === 'interlude');
  check('and then the second', await playAll() === 'stage,stage' && shown().view?.stage === 'act2');
}

{
  const server = new Server('r1', ...ACT1);
  await enter(server);
  hold();
  server.teammate({ type: 'advance', from: 'act1' });
  await hear(server);
  check('whoever is in the middle of something hears who has gone on, here they have done it in another window', useMoment.getState().moment === null && useMoment.getState().held?.leader === '你');
  const sent = requests.length;
  check('a question is not sent to a room that has moved on', !await askFreely({ characterId: 'ch_a', text: '在吗' }, () => {}) && requests.length === sent);
  check('the player goes after the others instead', await playAll() === 'stage' && shown().view?.stage === 'interlude');
  hold();
  server.teammate({ type: 'advance', from: 'interlude' });
  await hear(server);
  check('and the same goes for everything else', await act({ type: 'hint' }) === null && requests.length === sent + 1 && await playAll() === 'stage' && shown().view?.stage === 'act2');
}

console.log('free questions');
const line = (event: object) => `data: ${JSON.stringify(event)}\n\n: .\n\n`;
{
  const server = new Server('r1', ...start, meet('ch_a'));
  await enter(server);
  const heard: string[] = [];
  const question = { characterId: 'ch_a', text: '昨晚睡得好吗？' };
  const asking = askFreely(question, event => { heard.push(event.type); });
  check('asking the same twice is a double tap', await askFreely(question, () => {}) === false && sentTo('/case/ask').length === 1);
  const first = latest('/case/ask');
  const stream = first.stream();
  await stream.write(line({ type: 'delta', text: '还' }));
  await stream.lose();
  await pass(600);
  check('a broken answer is asked for again under the same id', sentTo('/case/ask').length === 2 && JSON.stringify(latest('/case/ask').body) === JSON.stringify(first.body));
  await latest('/case/ask').answer({ code: 'rate_limited', error: '上一个问题还没答完。' }, 429);
  await pass(1600);
  check('and again while the server is still busy with it', sentTo('/case/ask').length === 3 && shown().pending.length === 1);
  const second = latest('/case/ask').stream();
  const response = server.reply({ requestId: 'x'.repeat(20), action: ask('tp_01') });
  await second.write(line({ type: 'done', entry: { id: 't1', text: '还好。' }, view: server.view() }));
  await second.write(line({ type: 'authored', topicId: 'tp_01', response }));
  await second.end();
  check('answered', await asking && heard.join() === 'delta,done,authored');
  check('the view is up to date', shown().view?.suspects[0].topics.find(topic => topic.id === 'tp_01')?.done === true);

  const refused = askFreely({ characterId: 'ch_b', text: '你是谁？' }, () => {});
  await latest('/case/ask').answer({ code: 'not_available', error: '你们还没打过照面。' }, 409);
  check('a refusal is told', await refused === false && useNotice.getState().notice?.text === '你们还没打过照面。');
}
{
  const server = new Server('r1', ...ACT1);
  await enter(server);
  const answer = async (text: string) => {
    const stream = latest('/case/ask').stream();
    await stream.write(line({ type: 'done', entry: { id: text, text }, view: server.view() }));
    await stream.end();
  };
  const asking = askFreely({ characterId: 'ch_a', text: '昨晚睡得好吗？' }, () => {});
  server.teammate({ type: 'advance', from: 'act1' });
  await answer('不好。');
  await asking;
  check('a teammate who goes on does not take the answer away', useMoment.getState().moment === null && shown().view?.stage === 'act1');
  await pass(2500);
  check('until it has been read', await playAll() === 'stage' && shown().view?.stage === 'interlude');

  server.teammate({ type: 'advance', from: 'interlude' });
  await hear(server);
  await playAll();
  const askingAgain = askFreely({ characterId: 'ch_a', text: '现在呢？' }, () => {});
  server.game.all(...ACT2.slice(2, -1));
  server.teammate({ type: 'advance', from: 'act2' });
  await answer('还是不好。');
  await askingAgain;
  const looking = act(inspect('hs_101'));
  await latest('/case').answer({ code: 'wrong_stage', error: '现在不是调查的时候。' }, 409);
  await looking;
  check('or the player does something else', await playAll() === 'stage' && shown().view?.stage === 'accusation');
}
{
  const server = new Server('r1', ...ACT1);
  await enter(server);
  const asking = askFreely({ characterId: 'ch_a', text: '昨晚睡得好吗？' }, () => {});
  const advancing = act({ type: 'advance', from: 'act1' });
  await answerAction(server);
  void present(await advancing);
  check('nobody has to wait for an answer to go on', await playAll() === 'stage' && shown().view?.stage === 'interlude');
  await latest('/case/ask').answer({ code: 'wrong_stage', error: '现在不是调查的时候。' }, 409);
  await asking;
}

console.log('teammates');
{
  const server = new Server('r1', ...start);
  await enter(server);
  server.teammate(visit('sc_1'));
  server.teammate(inspect('hs_101'));
  const looking = act(meet('ch_a'));
  await answerAction(server);
  void present(await looking);
  await playAll();
  await pass(500);
  check('what they found is told', useNews.getState().news?.text.startsWith('顾平找到') === true, useNews.getState().news?.text);
  check('and is no notice', useNotice.getState().notice === null);
}
{
  /** Everything that comes on screen, if only for an instant. */
  const said: string[] = [];
  const stop = useNews.subscribe(({ news }) => { if (news) said.push(news.text); });
  const server = new Server('r1', ...ACT1.slice(0, -1));
  await enter(server);
  // Whoever has been away for a while gets it all at once.
  server.teammate(ACT1.at(-1)!);
  server.teammate({ type: 'advance', from: 'act1' });
  await hear(server);
  check('nothing is told in front of a curtain that is about to fall', useMoment.getState().moment?.kind === 'stage' && said.length === 0, said.join());
  notify('网络不通。');
  check('or behind it', useNotice.getState().notice === null);
  await playAll();
  await pass(500);
  check('but as soon as it is up', said.length === 1 && useNotice.getState().notice?.text === '网络不通。', said.join());
  useNews.getState().onDone();
  await pass(6000);

  const letGo = hold();
  server.teammate({ type: 'advance', from: 'interlude' });
  server.teammate(visit(server.view().scenes.find(({ locked, visited }) => !locked && !visited)!.id));
  server.teammate(server.game.offered().find(({ type }) => type === 'inspect')!);
  await hear(server);
  await pass(500);
  check('nor when the player is told that the others have gone on', useMoment.getState().held !== null && said.length === 1, said.join());
  letGo();
  await playAll();
  await pass(500);
  check('which is worth more than what they have found there', said.length === 2, said.join());
  stop();
}

finish();
