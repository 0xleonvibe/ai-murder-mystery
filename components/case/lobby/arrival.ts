'use client';

import { culpritWords } from '@/components/shared/culprit';
import type { RoomInfo } from '@/lib/client/api';
import { useCaseStore } from '@/lib/client/case-store';
import { notify } from '@/lib/client/feed';
import { MAX_DETECTIVES } from '@/lib/limits';
import { countOf } from '@/lib/numerals';
import type { CaseStage, ThemeKey } from '@/types/case';

export const isFull = ({ playerCount }: RoomInfo): boolean => playerCount >= MAX_DETECTIVES;

const DOING: Partial<Record<CaseStage, string>> = {
  prologue: '正在看序幕', interlude: '刚查完第一幕', act2: '正在查第二幕', accusation: '查完了现场，正在写呈文',
};

/** Why somebody stands at the door. `wasInside`: they had a seat a moment ago. Only the `room` knows whether they may come back. */
export function reasonToKnock(room: RoomInfo | null, wasInside: boolean): string {
  if (room?.removed) return '房主请你离开了这一局';
  if (!wasInside) return '有人请你一起查这桩案子';
  return room ? '你的座位让出去了，随时可以再进来' : '你已经不在这一局里了';
}

/** What they should know: who is inside, and how far those have got. */
export function greeting(room: RoomInfo, theme: ThemeKey): string {
  const { status, playerCount, led, stage = 'act1' } = room;
  const people = `${countOf(playerCount)}个人`;
  const doing = stage === 'showdown' ? culpritWords(theme).duelling : DOING[stage] ?? '正在查现场';
  if (isFull(room)) return `里面已经有${people}，坐满了。有人离开就能进来。`;
  if (status === 'finished') return '这桩案子已经结了，进来会直接看到结局。';
  const started = status !== 'lobby';
  if (playerCount) return started ? `里面有${people}，${doing}。进来就能一起查。` : `里面有${people}，还没翻开卷宗。`;
  if (led) return started ? '案子查到一半，里面的人刚走开。进来就能接着查。' : '里面的人刚走开，还没翻开卷宗。';
  return started ? '案子查到一半，里面现在没人。进来就由你带队，接着查。' : '里面现在没人，进来就由你带队。';
}

/** Said to those who come in late. Nobody else has to be told. */
const PROGRESS: Partial<Record<CaseStage, string>> = {
  prologue: '卷宗刚刚翻开，正在看序幕。',
  act1: '正在第一幕。前面查到的都在卷宗里，接着查就行。',
  interlude: '第一幕刚结束，正在幕间。前面查到的都在卷宗里。',
  act2: '正在第二幕。前面查到的都在卷宗里，接着查就行。',
  accusation: '现场查完了，正在写呈文。',
};
/** By then the lamp in front of the room is out. */
const ROOM_IS_OPEN_MS = 1400;

/** How far the others have got stands in the first view of the room only. */
export function tellProgress(roomId: string, theme: ThemeKey): void {
  const isInside = () => useCaseStore.getState().view?.roomId === roomId;
  const stop = useCaseStore.subscribe(({ view }) => {
    if (!view || !isInside()) return;
    stop();
    const progress = view.stage === 'showdown' ? culpritWords(theme).accused : PROGRESS[view.stage];
    if (progress) setTimeout(() => { if (isInside()) notify(progress); }, ROOM_IS_OPEN_MS);
  });
}
