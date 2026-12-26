'use client';

import { useRouter } from 'next/navigation';

import { InkButton, Stage, TextButton } from '@/components/kit';

import { DeadEnd } from './DeadEnd';
import { SpoiltPage } from './SpoiltPage';

/** The page sets a text in lines of the same length, so sentences of the same length break where they should. */
const PROBLEMS = {
  lost: { title: '没有这一页', text: '网址可能抄错了。案卷都在首页的架上。' },
  gone: { title: '找不到这一局', text: '可能是房间码输错了，也可能早就收走了。' },
  outdated: { title: '这一局接不上了', text: '这个案子后来改过。重新开一局，从头查起。' },
  busy: { title: '翻得太快了', text: '歇一分钟，再打开这一局。' },
  offline: { title: '网络断了', text: '这一局还在，什么都没丢。网络一好，就能接着玩。' },
  started: { title: '这一局已经开始了', text: '开局之后不能再加座位。等下一局再一起坐下。' },
  finished: { title: '这一局已经结束了', text: '真相已经揭晓，只有在座的人能翻看。' },
};
type ProblemKind = keyof typeof PROBLEMS;

interface RoomProblemProps {
  kind: ProblemKind;
  /** Only where another try may help. */
  onRetry?: () => void;
}

/** Why a room does not open, and the ways on from here. On a stage that is already there. */
export function RoomProblem({ kind, onRetry }: RoomProblemProps) {
  const router = useRouter();
  const goHome = () => router.push('/');
  return (
    <main>
      <DeadEnd {...PROBLEMS[kind]}>
        {onRetry && <InkButton label="重试" onPress={onRetry} />}
        {onRetry ? <TextButton label="回首页" className="mt-2" onPress={goHome} /> : <InkButton label="回首页" onPress={goHome} />}
      </DeadEnd>
    </main>
  );
}

/** The same as a page of its own. */
export function RoomProblemPage({ kind }: { kind: ProblemKind }) {
  const router = useRouter();
  return <Stage theme="tutorial"><RoomProblem kind={kind} onRetry={kind === 'busy' ? () => router.refresh() : undefined} /></Stage>;
}

/** The whole room broke, and has to be opened again from the start. */
export function RoomCrash({ onRetry }: { onRetry: () => void }) {
  return <Stage theme="tutorial"><SpoiltPage alone onRetry={onRetry} /></Stage>;
}
