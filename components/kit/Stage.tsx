'use client';

import { MotionConfig } from 'motion/react';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { flushSync, preload } from 'react-dom';

import { useSettings } from '@/lib/client/settings';
import type { ThemeKey } from '@/types/case';

import { shapeOf, type Shape } from './layout';
import { Remark, type Note } from './Remark';
import { ThemeContext } from './theme';
import { useKeptFocus } from './useKeptFocus';

interface StageInfo extends Shape {
  reducedMotion: boolean;
  /** Whatever must lie above the screen is portalled into `overlay`; `content` is what it covers. */
  overlay: HTMLElement | null;
  content: HTMLElement | null;
  /** Shows a word about a control right next to it. */
  remark: (text: string, about: Element) => void;
}

const StageContext = createContext<StageInfo | null>(null);

export function useStage(): StageInfo {
  const stage = use(StageContext);
  if (!stage) throw new Error('useStage needs a <Stage> above it');
  return stage;
}

/** On nearly every screen. Asked for together with the page, so that the first screen does not come up bare. */
const MATERIALS = ['metal', 'brass', 'shadow-high', 'shadow-low'];

interface StageProps {
  theme: ThemeKey;
  children: ReactNode;
}

/**
 * Root of every screen: theme, layout and what belongs on top. Fills the viewport, or the nearest ancestor that has a
 * transform. The children wait until its size is known, so nothing is ever drawn in the wrong layout.
 */
export function Stage({ theme, children }: StageProps) {
  for (const name of [`${theme}/paper`, ...MATERIALS]) preload(`/ui/${name}.webp`, { as: 'image' });
  const reducedMotion = useSettings(settings => settings.reduceMotion);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [content, setContent] = useState<HTMLElement | null>(null);
  const [overlay, setOverlay] = useState<HTMLElement | null>(null);
  const [shape, setShape] = useState<Shape | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  useKeptFocus(content);

  useEffect(() => {
    if (!root) return;
    let isTurned = false;
    const observer = new ResizeObserver(([entry]) => {
      const next = shapeOf(entry.contentRect.width, entry.contentRect.height);
      const change = () => setShape(now => (now?.layout === next.layout && now.size === next.size ? now : next));
      // At once: whatever watches a size further inside measures right after this, and has to find the new layout. Not so
      // the first time, because Safari has no sizes yet for what is put up from in here.
      if (isTurned) flushSync(change);
      else change();
      isTurned = true;
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);

  const info = useMemo(
    () => shape && { ...shape, reducedMotion, overlay, content, remark: (text: string, about: Element) => setNote({ text, about }) },
    [shape, reducedMotion, overlay, content],
  );
  const forget = useCallback(() => setNote(null), []);

  return (
    <div
      ref={setRoot}
      className="stage"
      data-theme={theme}
      data-layout={shape?.layout}
      data-size={shape?.size}
      data-motion={reducedMotion ? 'reduced' : 'full'}
    >
      <MotionConfig skipAnimations={reducedMotion}>
        <ThemeContext value={theme}>
          <StageContext value={info}>
            <div ref={setContent} className="absolute inset-0 outline-none!">{info && children}</div>
            <div ref={setOverlay} className="stage-overlay" />
            {note && <Remark note={note} onDone={forget} />}
          </StageContext>
        </ThemeContext>
      </MotionConfig>
    </div>
  );
}
