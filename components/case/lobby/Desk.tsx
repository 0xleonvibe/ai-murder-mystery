'use client';

import { useRouter } from 'next/navigation';
import type { ComponentProps, ReactNode } from 'react';

import { Art, BrassButton, useStage } from '@/components/kit';
import brand from '@/data/assets/brand.json';

import { OpenBook } from '../home/OpenBook';
import './lobby.css';

/** Where a case waits to be begun, or a newcomer to be let in: the open volume under the lamp, and the way home. */
export function Desk({ children, ...book }: ComponentProps<typeof OpenBook> & { children?: ReactNode }) {
  const router = useRouter();
  const { layout } = useStage();
  return (
    <>
      <Art asset={brand.cover[layout === 'tall' ? 'tall' : 'wide'].lit} dim={0.2} />
      <OpenBook {...book} />
      <BrassButton icon="back" aria-label="回首页" onPress={() => router.push('/')} className="book-back" />
      {children}
    </>
  );
}
