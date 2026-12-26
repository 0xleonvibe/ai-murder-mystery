import type { MouseEvent } from 'react';

import { feedback } from './feedback';
import { useStage } from './Stage';

/** For the <button> of a control: it answers every press, and when it is not available it says why. */
export function useControl(onPress: (() => void) | undefined, disabledReason: string | undefined) {
  const { remark } = useStage();
  const disabled = disabledReason !== undefined;
  return {
    'aria-disabled': disabled || undefined,
    onClick({ currentTarget }: MouseEvent<HTMLElement>) {
      feedback(disabled ? 'locked' : 'tap', disabled ? 'warning' : 'tap');
      if (disabled) remark(disabledReason, currentTarget);
      else onPress?.();
    },
  };
}
