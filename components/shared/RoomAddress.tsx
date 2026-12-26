'use client';

import { cn } from '@/lib/utils';

import { addressOf } from './invite';

/** The address of a room, to type or to select. It breaks between its parts if it can. */
export function RoomAddress({ code, className }: { code: string; className?: string }) {
  const { hostname, port } = new URL(addressOf(code));
  return (
    <p className={cn('select-all wrap-anywhere [-webkit-touch-callout:default]', className)}>
      {hostname}<wbr />{port && `:${port}`}<wbr />/room/<wbr />{code}
    </p>
  );
}
