// lib/client/classic/: what a tap turns into in a classic room, what its players hear of, and where the ways lead.
// Run: node --experimental-strip-types tests/client-classic.test.ts

import { FakeEventSource, latest, pass, requests, sentTo, settle } from './client-browser.ts';

import type { ChatMessage, GamePhase, PublicMessage, Room } from '@/types/game';

import { merge, readClue, readMessage } from '../lib/client/classic/messages.ts';
import { homeOf } from '../lib/client/classic/nav.ts';
import { newsBetween } from '../lib/client/classic/news.ts';
import { TABLE, advance, connect, disconnect, invite, say, search, useRoomStore, whisper } from '../lib/client/classic/store.ts';
import { useNotice } from '../lib/client/feed.ts';
import { FLOWS } from '../lib/game-engine/flow.ts';
import { moveOn, reclaimSeat, replacePlayers } from '../lib/game-engine/room-engine.ts';
import { investigateRoom, presentClue } from '../lib/game-engine/room-investigation.ts';
import { sayAloud, sayInPrivate, speakUp, takeBack, threadKey, writeInPrivate } from '../lib/game-engine/table-talk.ts';
import { castVote } from '../lib/game-engine/votes.ts';
import { withHost } from '../lib/room/host.ts';
import { check, finish } from './support/check.ts';
import { Table, scenario } from './support/classic.ts';

const [YOU, OTHER, NOBODY] = scenario.characters.map(({ id }) => id);
const shown = () => useRoomStore.getState();
const notice = () => useNotice.getState().notice?.text;
const answerState = (table: Table) => latest('/state').answer(table.view());
/** What the stream brings. */
const hear = (event: object) => FakeEventSource.current.say(event);

/** Opens the room, past the first moments: the stream is open and the view on screen. */
async function enter(table: Table): Promise<void> {
  requests.length = 0;
  connect(table.room.id);
  FakeEventSource.current.onopen?.();
  await answerState(table);
  await pass(200);
  if (sentTo('/state').length > 1) await answerState(table);
  requests.length = 0;
}

/** The attempt after a failure gets through. */
async function reconnect(table: Table): Promise<void> {
  await pass(1100);
  hear({ type: 'ping', rev: table.room.rev });
  await answerState(table);
}

let lines = 0;
const line = (playerId: string, content: string): PublicMessage & { playerId: never } =>
  ({ id: `line${(lines += 1)}`, role: 'player', characterId: playerId === 'p0' ? YOU : OTHER, playerId, content, timestamp: Date.now() + lines }) as never;
/** What the server makes of the line that was sent last. */
const heard = (move: 'group-chat' | 'private-chat') => (room: Room): Room => {
  const { id, message, targetCharacterId } = latest(`/${move}`).body as { id: string; message: string; targetCharacterId?: string };
  const said: ChatMessage = { id, role: 'player', characterId: targetCharacterId ?? YOU, playerId: 'p0', content: message, timestamp: Date.now() };
  return targetCharacterId ? writeInPrivate(room, said) : speakUp(room, said);
};

console.log('acting');
{
  const table = new Table('INVESTIGATION_1');
  await enter(table);
  const first = search('sc_1'), second = search('sc_1');
  await settle();
  check('a double tap is sent once', sentTo('/investigate').length === 1 && await second === null, String(sentTo('/investigate').length));
  let newlyFound: unknown;
  table.change(room => {
    const found = investigateRoom(room, scenario, 'p0', 'sc_1');
    newlyFound = found.result.newlyFound;
    return found.room;
  });
  await latest('/investigate').answer({ result: { newlyFound } });
  check('nor is there a second try before the room shows what has come of the first', await search('sc_1') === null && sentTo('/investigate').length === 1 && shown().busy.includes('search'));
  await answerState(table);
  check('then the finds are there', (await first)?.map(({ id }) => id).join() === 'sight_sc_1_1,ev_01,ev_02' && shown().view?.room.yourClues.length === 3 && !shown().busy.length);

  const refused = search('sc_1');
  await latest('/investigate').answer({ code: 'not_available', error: '这一轮能搜的次数用完了。' }, 409);
  await answerState(table);
  check('a refusal is told', await refused === null && notice() === '这一轮能搜的次数用完了。', notice());

  const late = advance('INVESTIGATION_1');
  await latest('/advance').answer({ code: 'stale_phase', error: '已经进入下一个阶段了。' }, 409);
  await answerState(table);
  check('that somebody else was faster is not', await late === null && notice() === '这一轮能搜的次数用完了。', notice());

  const left = search('sc_1');
  disconnect();
  await latest('/investigate').answer({ result: { newlyFound: [] } });
  check('whoever leaves is not kept waiting', await left === null && shown().view === null);
}

console.log('talking');
{
  const table = new Table('DISCUSSION_1');
  await enter(table);
  useRoomStore.setState({ drafts: { [TABLE]: '那天晚上我在厨房。' } });
  const told = say('那天晚上我在厨房。');
  await settle();
  check('a line is on screen at once, and gone from where it was typed', shown().outgoing[0]?.text === '那天晚上我在厨房。' && shown().drafts[TABLE] === '');
  table.change(heard('group-chat'));
  hear({ type: 'group_message', message: table.lastLine });
  check('until the table has heard it', shown().outgoing.length === 0 && shown().live.length === 1);
  await latest('/group-chat').answer({ ok: true });
  await answerState(table);
  await told;
  check('the view takes it over, and nobody hears it twice', shown().live.length === 0 && merge(shown().view!.room.groupChatHistory, shown().live).length === 1);
  check('without a word', notice() === undefined, notice());

  const lost = say('谁动过那盏灯？');
  await latest('/group-chat').lose();
  await answerState(table);
  await lost;
  check('words that did not get through go back to where they were typed', shown().drafts[TABLE] === '谁动过那盏灯？' && shown().outgoing.length === 0, JSON.stringify(shown().drafts));
  check('and the player is told', notice() === '网络不通。连上之后再试一次。', notice());
  disconnect();
}
{
  const table = new Table('DISCUSSION_1');
  await enter(table);
  const answerLost = say('谁动过那盏灯？');
  table.change(heard('group-chat'));
  await latest('/group-chat').lose();
  await answerState(table);
  await answerLost;
  check('only the answer got lost: the room knows the line, so nothing comes back', !shown().drafts[TABLE] && shown().outgoing.length === 0 && notice() === undefined, notice());

  const again = say('谁动过那盏灯？');
  await latest('/group-chat').lose();
  await answerState(table);
  await again;
  check('the same words a second time are not taken for the first', shown().drafts[TABLE] === '谁动过那盏灯？');

  const third = say('算了。');
  useRoomStore.setState({ drafts: { [TABLE]: '我想起来了' } });
  await latest('/group-chat').lose();
  await answerState(table);
  await third;
  check('what has been typed since stays', shown().drafts[TABLE] === '我想起来了');

  useNotice.setState({ notice: null });
  const quiet = invite();
  await latest('/group-chat').lose();
  await answerState(table);
  await quiet;
  check('that the others were not given the word is told', notice() === '网络不通。连上之后再试一次。', notice());
  disconnect();
}

console.log('in private');
{
  const table = new Table('DISCUSSION_1');
  await enter(table);
  const secret = whisper(OTHER, '别告诉别人。');
  await settle();
  const { id, ...sent } = latest('/private-chat').body as { id: string };
  check('a private word goes its own way', JSON.stringify(sent) === JSON.stringify({ targetCharacterId: OTHER, message: '别告诉别人。' }) && shown().outgoing[0].to === OTHER && shown().outgoing[0].id === id);
  table.change(heard('private-chat'));
  await latest('/private-chat').lose();
  await answerState(table);
  await secret;
  check('and is looked for there', !shown().drafts[OTHER] && shown().view?.room.yourPrivateChats[OTHER].length === 1, JSON.stringify(shown().drafts));

  const asked = whisper(NOBODY, '你那天晚上在哪里？');
  table.change(heard('private-chat'));
  hear({ type: 'room_state' });
  await pass(200);
  await answerState(table);
  check('a question that is being thought about is on the page once', shown().outgoing.length === 0 && shown().view?.room.yourPrivateChats[NOBODY].length === 1);
  table.change(room => takeBack(room, threadKey('p0', NOBODY), shown().view!.room.yourPrivateChats[NOBODY][0].id));
  await latest('/private-chat').answer({ code: 'no_answer', error: '没有答上来，再问一次试试。' }, 409);
  await answerState(table);
  await asked;
  check('without an answer it is as if it had not been asked', shown().drafts[NOBODY] === '你那天晚上在哪里？' && notice() === '没有答上来，再问一次试试。', JSON.stringify(shown().drafts));

  useNotice.setState({ notice: null });
  const cutOff = whisper(NOBODY, '你那天晚上在哪里？');
  table.change(heard('private-chat'));
  await latest('/private-chat').lose();
  await latest('/state').lose();
  check('as long as the room cannot be asked, nobody knows whether it was heard', shown().outgoing.length === 1 && !shown().drafts[NOBODY] && notice() === undefined, notice());
  await reconnect(table);
  await cutOff;
  check('it was: nothing has to be asked twice', shown().outgoing.length === 0 && !shown().drafts[NOBODY] && notice() === undefined, notice());

  const never = whisper(NOBODY, '你见过那把钥匙吗？');
  await latest('/private-chat').lose();
  await latest('/state').lose();
  await reconnect(table);
  await never;
  check('it was not: the words come back', shown().outgoing.length === 0 && shown().drafts[NOBODY] === '你见过那把钥匙吗？' && notice() === '网络不通。连上之后再试一次。', notice());

  const left = whisper(NOBODY, '算了。');
  await latest('/private-chat').lose();
  await latest('/state').lose();
  disconnect();
  await left;
  check('whoever leaves is not kept waiting', shown().view === null && notice() === undefined, notice());
}

console.log('listening');
{
  const table = new Table('DISCUSSION_1');
  await enter(table);
  const turn = { messageId: 'm1', characterId: NOBODY };
  hear({ type: 'npc_start', ...turn });
  hear({ type: 'npc_chunk', ...turn, text: '我一直' });
  hear({ type: 'npc_chunk', ...turn, text: '在后院。' });
  check('a line grows while it is said', shown().speaking.length === 1 && shown().speaking[0].text === '我一直在后院。');
  hear({ type: 'npc_done', ...turn, message: { id: 'm1', role: 'npc', characterId: NOBODY, content: '我一直在后院。', timestamp: Date.now() } });
  check('and is replaced by the whole of it', shown().speaking.length === 0 && shown().live.length === 1);
  await pass(1000);
  check('none of that needs the state', sentTo('/state').length === 0);

  hear({ type: 'npc_start', ...turn, messageId: 'm2' });
  hear({ type: 'npc_chunk', ...turn, messageId: 'm2', text: '其实' });
  await pass(29_000);
  hear({ type: 'npc_chunk', ...turn, messageId: 'm2', text: '我' });
  await pass(29_000);
  check('a pause is not the end', shown().speaking[0]?.text === '其实我');
  await pass(1100);
  check('but whoever is silent for half a minute has been cut off', shown().speaking.length === 0);

  hear({ type: 'npc_start', ...turn, messageId: 'm2b' });
  hear({ type: 'npc_chunk', ...turn, messageId: 'm2b', text: '那盏' });
  table.change(room => sayAloud(room, { id: 'm2b', role: 'npc', characterId: NOBODY, content: '那盏灯是我点的。', timestamp: Date.now() }));
  hear({ type: 'room_state' });
  await pass(200);
  await answerState(table);
  check('a line whose end got lost with the stream is not on screen twice', shown().speaking.length === 0 && shown().view?.room.groupChatHistory.length === 1);

  hear({ type: 'npc_start', ...turn, messageId: 'm3' });
  hear({ type: 'npc_error', ...turn, messageId: 'm3' });
  check('words that failed are told', shown().speaking.length === 0 && notice() === '有人张了张嘴，没说出来。再问一次试试。', notice());

  const half = { ...turn, messageId: 'm3b' };
  hear({ type: 'npc_chunk', ...half, text: '没有去过后院。' });
  hear({ type: 'npc_chunk', ...half, text: '真的。' });
  check('of a line whose beginning was missed, only that it is being said', shown().speaking[0]?.text === '' && shown().speaking.length === 1, JSON.stringify(shown().speaking));
  hear({ type: 'npc_done', ...half, message: { id: 'm3b', role: 'npc', characterId: NOBODY, content: '那天晚上我没有去过后院。真的。', timestamp: Date.now() } });
  check('until it is there as a whole', shown().speaking.length === 0 && shown().live.at(-1)?.content === '那天晚上我没有去过后院。真的。');

  const torn = { ...turn, messageId: 'm3c' };
  hear({ type: 'npc_start', ...torn });
  hear({ type: 'npc_chunk', ...torn, text: '我看见' });
  FakeEventSource.current.onerror?.();
  await reconnect(table);
  hear({ type: 'npc_chunk', ...torn, text: '下楼。' });
  check('nor does a line grow across a gap', shown().speaking[0]?.text === '我看见', JSON.stringify(shown().speaking));
  hear({ type: 'npc_done', ...torn, message: { id: 'm3c', role: 'npc', characterId: NOBODY, content: '我看见一个人影下楼。', timestamp: Date.now() } });
  await pass(200);
  await answerState(table);

  hear({ type: 'npc_busy' });
  check('that what was said last gets no answer stays on the table', shown().unanswered);
  hear({ type: 'group_message', message: line('p1', '那我换个人问。') });
  check('until somebody says something else', !shown().unanswered);
  hear({ type: 'npc_busy' });
  hear({ type: 'npc_start', ...turn, messageId: 'm3d' });
  check('or answers after all', !shown().unanswered);

  requests.length = 0;
  hear({ type: 'npc_start', ...turn, messageId: 'm4' });
  hear({ type: 'npc_busy' });
  hear({ type: 'phase_change', phase: 'INVESTIGATION_1', round: 1 });
  check('a new phase cuts everybody short', shown().speaking.length === 0 && !shown().unanswered);
  hear({ type: 'room_state' });
  await pass(200);
  check('and is fetched, once for everything that came together', sentTo('/state').length === 1);
  table.change(room => ({ ...room, currentPhase: 'INVESTIGATION_1' }));
  await answerState(table);
  check('the screens follow', shown().view?.room.currentPhase === 'INVESTIGATION_1');
  disconnect();
}

console.log('the end of a seat');
{
  const table = new Table('LOBBY');
  await enter(table);
  hear({ type: 'room_state' });
  await pass(200);
  await latest('/state').answer({ code: 'unauthenticated', error: '你还没有加入这个房间。' }, 401);
  check('whoever was sent away still sees the table, and is told by the connection', shown().connection === 'signed_out' && shown().view !== null);
  connect('r2');
  await latest('/state').answer({ code: 'outdated', error: '这个案子后来改过，这一局接不上了。重新开一间吧。' }, 404);
  check('a case that has been changed', shown().connection === 'outdated' && shown().view === null);
  connect('r3');
  await latest('/state').answer({ code: 'not_found', error: '找不到这个房间。' }, 404);
  check('a room that is gone', shown().connection === 'gone');
  disconnect();
}

console.log('messages');
{
  const table = new Table('INVESTIGATION_1').change(room => investigateRoom(room, scenario, 'p1', 'sc_1').room);
  const read = () => table.view().room.groupChatHistory.map(message => readMessage(message, table.view()));
  const [sight, found, note] = read();
  const place = scenario.locations.find(({ id }) => id === 'sc_1')!.name;
  check('a clue for everybody lies on the table as one, with its place', found.kind === 'clue' && found.clue.id === 'ev_01' && found.clue.title === '空底座' && found.clue.place === place && !found.shownBy, JSON.stringify(found));
  check('so does what everybody can see there', sight.kind === 'clue' && sight.clue.title === `${place}所见` && sight.clue.place === place, JSON.stringify(sight));
  check('of the others there is a note', note.kind === 'note' && note.text.includes(place), JSON.stringify(note));

  table.change(room => presentClue({ ...room, currentPhase: 'DISCUSSION_2' }, 'p1', 'ev_02'));
  const shownClue = read().at(-1)!;
  check('a clue that is shown bears the name of the character', shownClue.kind === 'clue' && shownClue.clue.id === 'ev_02' && shownClue.shownBy === scenario.characters[1].name && shownClue.clue.place === undefined, JSON.stringify(shownClue));

  table.change(room => ({ ...room, players: room.players.map(player => ({ ...player, name: `小【明】${player.name}` })) }));
  table.change(room => sayAloud(room, line('p0', '【搜证】我什么也没找到'), line('p1', '【出示线索·甲】胡说')));
  check('brackets in a name or in a line mean nothing', read().slice(-2).every(({ kind }) => kind === 'speech') && JSON.stringify(read().at(-3)) === JSON.stringify(shownClue));
  check('you know which lines are yours', read().slice(-2).map(entry => entry.kind === 'speech' && entry.mine).join() === 'true,false');
  const old = { id: 'old', role: 'system', content: '【公共线索·旧书房】半截蜡烛', timestamp: 0 } as const;
  check('what an old room has kept is told as it is', JSON.stringify(readMessage(old, table.view())) === JSON.stringify({ kind: 'narration', id: 'old', text: old.content }));

  check('a clue is called by the name in front of it', readClue({ id: 'a', content: '签到簿：记着时间' }).title === '签到簿' && readClue({ id: 'a', content: '签到簿：记着时间' }).text === '记着时间');
  check('or else after its place', readClue({ id: 'a', content: '灯油少了一半，像是有人整夜点着它', foundAt: '后院' }).title === '后院的线索' && readClue({ id: 'a', content: '签到簿：' }).title === '一条线索');
}

console.log('news');
{
  const before = (phase: GamePhase, step = (room: Room) => room) => new Table(phase).change(step);
  const news = (table: Table, step: (room: Room) => Room, playerId = 'p0') => {
    const was = table.view(playerId);
    return newsBetween(was, table.change(step).view(playerId)).join('|');
  };
  const voted = (room: Room) => room.players.reduce((next, player, i) => castVote(next, scenario, player, [NOBODY, YOU][i]), room);
  check('a tie', news(before('VOTING', voted), room => ({ ...moveOn(room, scenario, 'p0', {}, 0) })) === '平票，只在票数最多的几个人里再投一次。');
  check('a vote is nobody\'s business', news(before('VOTING'), room => castVote(room, scenario, room.players[1], NOBODY)) === '');
  check('somebody sits down', news(before('LOBBY'), room => ({ ...room, players: [...room.players, { ...room.players[1], id: 'p2', publicId: 'public2', name: '林晚' }] })) === '林晚坐下了。');
  check('somebody leaves', news(before('LOBBY'), room => ({ ...room, players: room.players.slice(0, 1) })) === '顾平离开了。');
  const gone = (room: Room) => replacePlayers(room, scenario, ({ id }) => id === 'p1');
  const [, { name }] = scenario.characters;
  check('somebody is replaced', news(before('DISCUSSION_1'), gone) === `顾平离席了，${name}由别人接着演。`);
  check('and comes back', news(before('DISCUSSION_1', gone), room => reclaimSeat(room, 'p1')) === `顾平回来了，接着演${name}。`);
  const whisperTo = (room: Room) => sayInPrivate(room, `p1:${YOU}`, line('p1', '过来一下。'));
  check('a private word', news(before('DISCUSSION_1'), whisperTo) === `${name}私下跟你说了句话。`);
  check('not to whoever has said it', news(before('DISCUSSION_1'), whisperTo, 'p1') === '');
  const handedOver = (room: Room) => withHost(room, 'p1');
  check('another host', news(before('DISCUSSION_1'), handedOver) === '现在由顾平主持。' && news(before('DISCUSSION_1'), handedOver, 'p1') === '现在由你来主持。');
  check('of no use to anybody after the end', news(before('REVEAL'), handedOver) === '' && news(before('REVEAL'), handedOver, 'p1') === '');
  const over = new Table('REVEAL').view(), invited = { ...over, room: { ...over.room, nextGameBy: '顾平' } };
  check('somebody has opened the next game', newsBetween(over, invited).join() === '顾平又开了一局。' && newsBetween(invited, invited).join() === '');
  const hostGone = (room: Room) => handedOver(replacePlayers(room, scenario, ({ id }) => id === 'p0'));
  const everything = (room: Room) => sayInPrivate(hostGone(room), `p0:${OTHER}`, line('p0', '我先走了。'));
  const replaced = `沈砚离席了，${scenario.characters[0].name}由别人接着演，现在由你来主持。`;
  check('because the host is replaced: one sentence', news(before('DISCUSSION_1'), hostGone, 'p1') === replaced, news(before('DISCUSSION_1'), hostGone, 'p1'));
  check('nothing else is left out', news(before('DISCUSSION_1'), everything, 'p1') === `${replaced}|${scenario.characters[0].name}私下跟你说了句话。`);

  const table = new Table('VOTING').change(voted);
  await enter(table);
  table.change(room => ({ ...moveOn(room, scenario, 'p0', {}, 0) }));
  hear({ type: 'vote_update', voteCount: 0 });
  await pass(200);
  await answerState(table);
  check('and it is said wherever they are looking', notice() === '平票，只在票数最多的几个人里再投一次。', notice());
  table.change(room => handedOver(sayInPrivate(room, `p1:${YOU}`, line('p1', '过来一下。'))));
  hear({ type: 'room_state' });
  await pass(200);
  await answerState(table);
  const told = [notice()];
  for (let i = 0; i < 2; i += 1) { useNotice.getState().onDone(); told.push(notice()); }
  check('one after the other', told.join() === `平票，只在票数最多的几个人里再投一次。,现在由顾平主持。,${name}私下跟你说了句话。`, told.join());
  disconnect();
}

console.log('ways');
{
  const homes = Object.fromEntries(FLOWS.standard.map(phase => [phase, homeOf(phase)]));
  const expected = {
    READING: 'script', INTRO: 'table', DISCUSSION_1: 'table', INVESTIGATION_1: 'search', DISCUSSION_2: 'table', INVESTIGATION_2: 'search',
    FINAL_DISCUSSION: 'table', VOTING: 'vote', REVEAL: 'reveal',
  };
  for (const [phase, home] of Object.entries(expected)) check(`${phase}: the way home leads to ${home}`, homes[phase] === home, homes[phase]);
}

finish();
