'use client';

import { cn } from '@/lib/utils';

import { feedback } from './feedback';

interface TextButtonProps {
  label: string;
  onPress: () => void;
  className?: string;
}

/** The quietest action on paper: words with a line under them. */
export function TextButton({ label, onPress, className }: TextButtonProps) {
  return (
    <button type="button" className={cn('text-button', className)} onClick={() => { feedback('tap'); onPress(); }}>
      <span>{label}</span>
    </button>
  );
}
