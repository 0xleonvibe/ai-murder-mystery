'use client';

import { Ticker } from '@/components/kit';
import { useNews } from '@/lib/client/feed';
import { follow, useMoment } from '@/lib/client/moments';
import { shortened } from '@/lib/client/news';
import type { CaseStage } from '@/types/case';

/** Where whoever leads has taken everybody. */
const GOING_ON: Record<CaseStage, string> = {
  briefing: '从头来过', prologue: '翻开卷宗', act1: '进入第一幕', interlude: '进入幕间', act2: '进入第二幕', accusation: '写呈文',
  showdown: '去对质', epilogue: '去看结果',
};

/**
 * What the others do, one line at a time. If they have gone on while this player is in the middle of something, the line
 * says so and stays, with the way after them.
 */
export function News() {
  const { news, onDone } = useNews();
  const { held, moment } = useMoment();
  const ahead = held && !moment ? { id: held.to, text: `${shortened(held.leader)}带大家${GOING_ON[held.to]}` } : null;
  return <Ticker news={ahead ?? news} action={ahead ? { label: '跟上', onPress: follow } : undefined} onDone={onDone} />;
}
