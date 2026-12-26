'use client';

import { cn } from '@/lib/utils';

import { feedback } from './feedback';
import { Icon, type IconName } from './Icon';

type BrassButtonProps = {
  onPress: () => void;
  /** Switched on, or the panel it opens is open. */
  active?: boolean;
  className?: string;
} & ({ label: string; icon?: IconName } | { icon: IconName; label?: undefined; 'aria-label': string });

/** A blackened brass key: secondary actions that belong to the furniture, not to the page. */
export function BrassButton({ label, icon, onPress, active, className, ...rest }: BrassButtonProps) {
  return (
    <button type="button" className={cn('brass-button brass', active && 'brass-bright', className)} data-bare={label === undefined || undefined} aria-pressed={active} onClick={() => { feedback('tap'); onPress(); }} {...rest}>
      {icon && <Icon name={icon} />}
      {label && <span>{label}</span>}
    </button>
  );
}
