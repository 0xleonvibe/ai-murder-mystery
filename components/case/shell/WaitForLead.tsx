'use client';

import { Phrases } from '@/components/shared/Phrases';
import { hostOf } from '@/lib/client/view';

import { useView } from '../useView';

/**
 * Stands where everybody waits for the one who leads. `text` says what for, given their name. While they are away it
 * says instead what becomes of the others.
 */
export function WaitForLead({ text }: { text: (name: string) => string }) {
  const host = hostOf(useView().detectives);
  return <Phrases text={host?.connected ? text(host.name) : `${host?.name ?? '带队的人'}掉线了。一分半钟不回来，就换人带队。`} />;
}
