import type { Metadata } from 'next';

import { miniAssets } from '@/tests/fixtures/mini-case';
import type { ThemeKey } from '@/types/case';

import { KitGallery, type ViewName } from './KitGallery';

export const metadata: Metadata = { title: '组件陈列' };

interface Props {
  searchParams: Promise<{ view?: ViewName; theme?: ThemeKey; text?: 'long' }>;
}

/** `?view=interview&theme=storm&text=long` shows one screen at the size of the window, for screenshots. */
export default async function KitPage({ searchParams }: Props) {
  const { view, theme, text } = await searchParams;
  return <KitGallery art={miniAssets} view={view} theme={theme} long={text === 'long'} />;
}
