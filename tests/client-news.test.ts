// lib/client/news.ts and feed.ts: what the others are said to have done, and when the player is told.
// Run: node --experimental-strip-types tests/client-news.test.ts

import { pass } from './client-browser.ts';

import type { CaseLogEntry, CaseStage, CaseView } from '@/types/case';

import { announce, clearNotices, hush, notify, tell, useNews, useNotice } from '../lib/client/feed.ts';
import { leadBetween, linesOf, newsBetween, type News } from '../lib/client/news.ts';
import { check, finish } from './support/check.ts';

type Entry = Pick<CaseLogEntry, 'id' | 'kind' | 'byPublicId' | 'cardIds' | 'cost'>;
const NAMES = { p1: '沈砚', p2: '顾平', p3: '林晚', p4: '一个名字特别长的人' };
type Person = keyof typeof NAMES;

/** What this player sees, who is 沈砚. */
function view(log: Entry[], { host = 'p1' as Person, away = [] as Person[], stage = 'act1' as CaseStage } = {}): CaseView {
  return {
    stage,
    detectives: Object.entries(NAMES).map(([publicId, name]) => ({ publicId, name, isSelf: publicId === 'p1', isHost: publicId === host, connected: !away.some(id => id === publicId) })),
    log: log.map(entry => ({ ...entry, text: '……', at: 0 })),
    evidence: [{ id: 'ev_01' }, { id: 'ev_02' }, { id: 'ev_03' }],
    statements: [{ id: 'st_01', characterId: 'ch_a' }, { id: 'st_02', characterId: 'ch_a' }, { id: 'st_03', characterId: 'ch_b' }],
    suspects: [{ id: 'ch_a', name: '示例甲' }, { id: 'ch_b', name: '示例乙' }],
  } as unknown as CaseView;
}
let entries = 0;
const entry = (byPublicId: string, kind: CaseLogEntry['kind'], ...cardIds: string[]): Entry => ({ id: `log-${(entries += 1)}`, kind, byPublicId, ...(cardIds.length ? { cardIds } : {}) });
const hint = (byPublicId: string): Entry => ({ ...entry(byPublicId, 'hint'), cost: 2 });
const says = (...log: Entry[]): string => linesOf(newsBetween(view([]), view(log))).map(({ text }) => text).join('|');

console.log('one thing');
{
  const old = entry('p2', 'gain', 'ev_01');
  const news = newsBetween(view([old]), view([old, entry('p1', 'gain', 'ev_02'), entry('p2', 'gain', 'ev_03'), entry('p2', 'stage')]));
  check('only what others did, only once, and not that the stage has changed', linesOf(news).map(({ text }) => text).join() === '顾平找到一样东西', JSON.stringify(news));
  check('a statement', says(entry('p2', 'gain', 'st_01')) === '顾平问出一句证词');
  check('a place', says(entry('p2', 'gain')) === '顾平打听到一个新地方');
  check('a lie, with the name of whoever told it, but not its words', says(entry('p2', 'break', 'st_01', 'ev_01')) === '顾平拆穿了示例甲的一句话');
  check('a link', says(entry('p2', 'link')) === '顾平连上了一个疑问');
  check('a conclusion', says(entry('p2', 'deduce', 'fa_01')) === '顾平想通了一件事');
  check('a hint, with what it costs everybody', says(hint('p2')) === '顾平问了助手，全队 −2 分');
  check('a mistake, with its price', says(entry('p2', 'miss')) === '顾平没对上，信誉少一格');
  check('somebody new', says(entry('p3', 'join')) === '林晚加入了调查');
  check('a long name is cut', says(entry('p4', 'gain', 'ev_01')) === '一个名字…找到一样东西', says(entry('p4', 'gain', 'ev_01')));
}

console.log('several at once');
{
  const finds = [entry('p2', 'gain', 'ev_01'), entry('p3', 'gain', 'ev_02'), entry('p2', 'gain', 'ev_03')];
  check('of one kind are counted', says(...finds) === '顾平、林晚又找到三样东西');
  check('three people are not all named', says(...finds, entry('p4', 'gain', 'ev_01')) === '顾平等三人又找到四样东西');
  check('two lies of one person', says(entry('p2', 'break', 'st_01', 'ev_01'), entry('p2', 'break', 'st_02', 'ev_01')) === '顾平拆穿了示例甲的两句话');
  check('and of two', says(entry('p2', 'break', 'st_01', 'ev_01'), entry('p2', 'break', 'st_03', 'ev_01')) === '顾平拆穿了两句假话');
  check('two kinds, if there is room', says(entry('p2', 'gain', 'ev_01'), entry('p2', 'gain', 'st_01')) === '顾平找到一样东西，问出一句证词');
  check('otherwise what matters most', says(entry('p2', 'break', 'st_01', 'ev_01'), entry('p2', 'gain', 'st_02')) === '顾平拆穿了示例甲的一句话');
  check('or how many, if it was not one person', says(entry('p2', 'break', 'st_01', 'ev_01'), entry('p3', 'gain', 'st_02')) === '顾平、林晚又有两处进展');
  check('what costs something has a line of its own', says(...finds, entry('p2', 'miss')) === '顾平没对上，信誉少一格|顾平、林晚又找到三样东西');
  check('so have two mistakes', says(entry('p2', 'miss'), entry('p3', 'miss')) === '顾平、林晚两次没对上');
  check('and several hints, with the sum', says(hint('p2'), hint('p2'), hint('p2')) === '顾平问了助手三次，全队 −6 分');
  check('whoever has missed a lot gets the sum of it', says(...finds, entry('p2', 'miss'), entry('p3', 'miss'), entry('p4', 'join')) === '顾平、林晚又找到三样东西');
  const longest = Math.max(...[finds, [entry('p4', 'break', 'st_01', 'ev_01')], [entry('p2', 'break', 'st_01', 'ev_01'), entry('p3', 'deduce', 'fa_01')]].map(log => says(...log).length));
  check('a line stays short', longest <= 17, String(longest));
}

console.log('other stages');
{
  const during = (stage: CaseStage, ...log: Entry[]) => linesOf(newsBetween(view([], { stage }), view(log, { stage }))).map(({ text }) => text).join('|');
  check('before the start everybody sees who signs in', during('briefing', entry('p3', 'join')) === '');
  check('a round that is won is seen by all', during('showdown', entry('p2', 'break', 'ev_01')) === '');
  check('one that is lost costs a chance', during('showdown', entry('p2', 'miss', 'ev_01')) === '顾平没驳倒，机会少一次');
}

console.log('who leads');
{
  const change = (before: Parameters<typeof view>[1], now: Parameters<typeof view>[1]) => leadBetween(view([], before), view([], now));
  check('nothing has changed', change({ host: 'p2' }, { host: 'p2', away: ['p2'] }) === null);
  check('somebody else stands in', change({ host: 'p2' }, { host: 'p3', away: ['p2'] })?.text === '顾平掉线了，林晚带队');
  const mine = change({ host: 'p2' }, { host: 'p1', away: ['p2'] });
  check('this player does, and has to notice', mine?.text === '顾平掉线了，先由你带队' && mine.isMine);
  const back = change({ host: 'p1', away: ['p2'] }, { host: 'p2' });
  check('the owner is back', back?.text === '顾平回来了，继续带队' && back.isMine);
  check('nobody else is troubled with it in capitals', change({ host: 'p3', away: ['p2'] }, { host: 'p2' })?.isMine === false);
  check('it is news for the others', linesOf(newsBetween(view([], { host: 'p2' }), view([entry('p3', 'gain', 'ev_01')], { host: 'p3', away: ['p2'] }))).map(({ text }) => text).join('|') === '顾平掉线了，林晚带队|林晚找到一样东西');
}

console.log('after the end');
{
  const over = (options: Parameters<typeof view>[1] = {}, nextGameBy?: string) => ({ ...view([], { stage: 'epilogue', ...options }), epilogue: { truth: {} }, nextGameBy }) as CaseView;
  const told = (before: CaseView, now: CaseView) => linesOf(newsBetween(before, now)).map(({ text }) => text).join('|');
  check('somebody has opened the next game', told(over(), over({}, '顾平')) === '顾平又开了一局');
  check('whatever they are called, it fits next to the way back on the smallest phone: nine letters', told(over(), over({}, '欧阳明月娘子')) === '欧阳明…又开了一局' && told(over(), over({}, '欧阳明月')) === '欧阳明月又开了一局');
  check('which is said once', told(over({}, '顾平'), over({}, '顾平')) === '' && told(over({}, '顾平'), over({}, '林晚')) === '');
  const [host, left] = [over({ host: 'p2' }), over({ host: 'p1', away: ['p2'] })];
  check('nobody has to lead those who are still there', leadBetween(host, left) === null && told(host, over({ host: 'p3', away: ['p2'] })) === '');
}

const line = () => useNews.getState().news?.text;
const notice = () => useNotice.getState().notice?.text;
/** It has been there long enough. */
const read = () => useNews.getState().onDone();
const found = (who: string): News => ({ what: 'evidence', who });

console.log('news, one line at a time');
{
  tell([found('顾平')]);
  check('at once', line() === '顾平找到一样东西');
  tell([found('顾平'), found('林晚')]);
  check('the next has to wait', line() === '顾平找到一样东西');
  read();
  await pass(4900);
  tell([{ what: 'miss', who: '林晚' }]);
  check('for a while there is nothing', line() === undefined);
  await pass(200);
  check('then what has gathered, one after the other', line() === '林晚没对上，信誉少一格');
  read();
  await pass(500);
  check('as few lines as possible', line() === '顾平、林晚又找到两样东西');
  read();
  await pass(6000);
  check('until there is no more', line() === undefined);
}

console.log('while nobody would see it');
{
  const seen = hush('news');
  tell([found('顾平')]);
  notify('网络不通。');
  check('news waits behind a layer, a notice does not', line() === undefined && notice() === '网络不通。');
  await pass(60_000);
  tell([found('林晚')]);
  seen();
  check('it does not come in the very moment the layer goes', line() === undefined);
  await pass(500);
  check('but right after, as one line', line() === '顾平、林晚又找到两样东西');
  await pass(300);
  const again = hush('news');
  tell([found('顾平')]);
  check('what could not be read yet is taken back', line() === undefined);
  again();
  await pass(500);
  check('and told together with the rest', line() === '顾平、林晚又找到三样东西');
  await pass(2000);
  hush('news')();
  await pass(500);
  check('what was read is not said again', line() === undefined);
  useNotice.getState().onDone();

  const played = hush('all');
  notify('卷宗里有前面查到的。');
  tell([found('顾平')]);
  await pass(120_000);
  check('during a performance there is neither', line() === undefined && notice() === undefined);
  const more = hush('all');
  played();
  await pass(500);
  check('nor between two of them', line() === undefined && notice() === undefined);
  more();
  await pass(500);
  check('nothing is lost', line() === '顾平找到一样东西' && notice() === '卷宗里有前面查到的。');
  hush('all')();
  await pass(500);
  check('a notice that was only a glimpse comes back', notice() === '卷宗里有前面查到的。');
  clearNotices();
  check('leaving the room takes everything away', line() === undefined && notice() === undefined);
  await pass(6000);
  check('for good', line() === undefined && notice() === undefined);
}

console.log('notices');
{
  announce(['一', '二']);
  check('one at a time', notice() === '一');
  notify('网络不通。');
  check('trouble comes first', notice() === '网络不通。');
  useNotice.getState().onDone();
  check('the rest follows', notice() === '二');
  announce(['三', '四', '五', '六']);
  const rest: (string | undefined)[] = [];
  for (useNotice.getState().onDone(); notice(); useNotice.getState().onDone()) rest.push(notice());
  check('only the newest three wait', rest.join() === '四,五,六');
}

finish();
