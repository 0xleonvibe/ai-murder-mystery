'use client';

import { useRef, type RefObject } from 'react';

import { InkButton, useStage, type HoldPhase } from '@/components/kit';

interface SealBarProps {
  /** What is not filled in yet. */
  empty: string[];
  /** The seal is on the paper. */
  sealed: boolean;
  /** The seal is being pressed down, or has been let go. */
  onCharge: (charging: boolean) => void;
  /** Held long enough. */
  onSealed: () => void;
  ref: RefObject<HTMLButtonElement | null>;
}

/** The same time is in Accusation.css and SealTool.css. */
const CHARGE = { ms: 1250 };

/** 按住落印: held down until the seal is on the paper. After that nothing can be changed any more. */
export function SealBar({ empty, sealed, onCharge, onSealed, ref }: SealBarProps) {
  const { remark } = useStage();
  const isHeld = useRef(false);
  const charge = (phase: HoldPhase) => {
    if (isHeld.current && phase === 'up') remark('按住别放，等印落到纸上', ref.current!);
    isHeld.current = phase === 'held';
    onCharge(isHeld.current);
  };
  return (
    <InkButton
      ref={ref}
      className="seal-bar"
      label={sealed ? '已落印' : '按住，落印'}
      note={sealed ? '呈文这就送上去' : '落了印就不能再改'}
      disabledReason={sealed ? '印已经落下了' : empty.length ? `还空着：${empty.join('、')}` : undefined}
      hold={CHARGE}
      sound="stamp"
      onCharge={charge}
      onPress={onSealed}
    />
  );
}
