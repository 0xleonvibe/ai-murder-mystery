import { Lamp, type LampLevel } from '@/components/kit';

import './Chances.css';

const WORDS = ['灯灭了', '最后一次机会', '还有两次机会', '还有三次机会'];

/** The lamp stands on our side of the table. It has three levels, and they are the mistakes that can still be made. */
export function Chances({ left, busy }: { left: number; busy: boolean }) {
  return (
    <div className="chances" data-left={left}>
      <Lamp scenic level={Math.min(left, 3) as LampLevel} size="100%" busy={busy} />
      <span key={left} role="status" className="chances-tag brass">{WORDS[left] ?? `还有 ${left} 次机会`}</span>
    </div>
  );
}
