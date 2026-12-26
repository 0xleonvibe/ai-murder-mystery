'use client';

import { useRouter } from 'next/navigation';

import { InkButton, TextButton } from '@/components/kit';

import { DeadEnd } from './DeadEnd';

interface SpoiltPageProps {
  onRetry: () => void;
  /** No navigation around it: the way out has to be on the page itself. */
  alone?: boolean;
}

/** In place of a screen that broke. The room and everything found in it are still there. */
export function SpoiltPage({ onRetry, alone }: SpoiltPageProps) {
  const router = useRouter();
  return (
    <DeadEnd damp title="这一页受潮了" text="字化开了，看不清。查到的东西都没丢，再翻一次多半就好。">
      <InkButton label="再翻一次" onPress={onRetry} />
      {alone && <TextButton label="回首页" className="mt-2" onPress={() => router.push('/')} />}
    </DeadEnd>
  );
}
