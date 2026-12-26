'use client';

import { Dab, SheetHead, TextButton, useStage } from '@/components/kit';
import type { SuspectView } from '@/types/case';

import './Head.css';

interface HeadProps {
  person: SuspectView;
  /** Somebody else has talked to them since this page was written. */
  news: boolean;
  onOpen: () => void;
}

/** The head of the page: whose words these are, and the way to all of them. */
export function Head({ person: { name, title }, news, onOpen }: HeadProps) {
  const { layout } = useStage();
  return (
    <SheetHead title={name} note={title} size={layout === 'wide' ? 'title' : 'head'} className="talk-head">
      <TextButton label="全部记录" onPress={onOpen} />
      {news && <Dab className="talk-news" />}
    </SheetHead>
  );
}
