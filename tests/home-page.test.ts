// What the home page says about the games of this device, and what it takes from a script that somebody brings along.

import type { CaseCard, SeatedGame } from '@/types/case';

import { readScript } from '../components/case/home/ownScript.ts';
import { ago, isSpoilt, progressOf, unfinishedOf, wayInto } from '../components/case/home/played.ts';
import { resolveFlow } from '../lib/game-engine/flow.ts';
import { check, finish } from './support/check.ts';

const seat = (code: string, finished: boolean) => ({ roomId: code, code, updatedAt: 0, finished });
const detective = (code: string, finished = false): SeatedGame => ({ ...seat(code, finished), mode: 'detective', stage: finished ? 'epilogue' : 'act2', ...(finished ? { rank: 'A' } : {}) });
const classic = (code: string, finished = false, flow: 'standard' | 'quick' = 'standard'): SeatedGame =>
  ({ ...seat(code, finished), mode: 'classic', phase: finished ? 'REVEAL' : 'DISCUSSION_1', phaseSequence: resolveFlow(flow) });
const cardOf = (...games: SeatedGame[]) => ({ games }) as CaseCard;

console.log('The games of this device:');
{
  check('the key leads to the latest that is not over', unfinishedOf(cardOf(detective('A', true), classic('B'), detective('C')))?.code === 'B' && unfinishedOf(cardOf(detective('A', true))) === undefined);
  check('each way in has its word', [detective('A'), classic('B'), detective('C', true), classic('D', true)].map(wayInto).join() === '继续调查,回到座位,翻看案卷,翻看案卷');
  check('and says how far one has come', [detective('A'), detective('B', true), classic('C', true)].map(progressOf).join() === '第二幕,评级 A,真相揭晓');
  check('a short classic game has no first round', progressOf(classic('A')) === '第一轮讨论' && progressOf(classic('A', false, 'quick')) === '讨论');
  const MINUTE = 60_000;
  check('and when that was', [0, 59_999, MINUTE, 2 * MINUTE, 119 * MINUTE, 2 * 60 * MINUTE, 25 * 60 * MINUTE].map(ago).join() === '刚才,刚才,一分钟前,两分钟前,一小时前,两小时前,一天前');
}

console.log('One truth for both ways to play:');
{
  const spoilt = (card: CaseCard) => (['detective', 'classic'] as const).filter(mode => isSpoilt(card, mode)).join();
  check('a game that goes on spoils nothing', spoilt(cardOf()) === '' && spoilt(cardOf(detective('A'), classic('B'))) === '');
  check('one that is over spoils the other way', spoilt(cardOf(detective('A', true))) === 'classic' && spoilt(cardOf(classic('A', true))) === 'detective');
  check('the same way can always be played again', spoilt(cardOf(detective('A', true), classic('B', true))) === '');
  check('the best rank is remembered for longer than its game', spoilt({ bestRank: 'S' } as CaseCard) === 'classic');
}

console.log('A script of their own:');
{
  const written = (script: unknown) => readScript(JSON.stringify(script));
  const people = [{ name: '甲', occupation: '船工' }, { name: '乙' }];
  const script = written({ title: '渡口', characters: people, estimatedDuration: 60 });
  check('title and people are taken from it', typeof script !== 'string' && script.title === '渡口' && script.suspects.map(({ name, title }) => name + title).join() === '甲船工,乙');
  check('and how long it takes, the short game less', typeof script !== 'string' && script.lengths !== undefined && Math.abs(script.lengths.standard - 60) <= 2 && script.lengths.quick < script.lengths.standard);
  check('what it does not say is left open', [undefined, 'lang', NaN].every(estimatedDuration => {
    const open = written({ characters: people, estimatedDuration });
    return typeof open !== 'string' && open.title === '自带剧本' && open.lengths === undefined;
  }));
  check('somebody without a name does not break the page', typeof written({ characters: [null, 7, {}] }) !== 'string');
  check('something else is refused at once', [readScript('{"title":'), ...[null, [], 'x', {}, { characters: [] }].map(written)].every(problem => typeof problem === 'string' && problem.length > 0));
}

finish();
