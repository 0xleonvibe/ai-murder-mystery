'use client';

import { SheetHead, Tied } from '@/components/kit';

import { useView } from '../useView';
import './EndingText.css';

/** How the story ends. */
export function EndingText() {
  const { epilogue } = useView();
  if (!epilogue) return null;
  return (
    <article className="ending-text">
      <SheetHead title={epilogue.title} />
      {epilogue.paragraphs.map((text, i) => <p key={i}><Tied text={text} /></p>)}
    </article>
  );
}
