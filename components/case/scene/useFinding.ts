'use client';

import { useIsPresent } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { feedback } from '@/components/kit';
import { act } from '@/lib/client/case-store';
import { DOUBLE_TAP_MS } from '@/lib/client/double-tap';
import { present, type Outcome } from '@/lib/client/moments';
import { useNav } from '@/lib/client/nav';
import type { CardView } from '@/types/case';

import type { Target } from './spots';

/** What came of a closer look, until the player has put it away. */
export interface Finding extends Target {
  text: string;
  /** What was taken from there just now, as long as it has not gone into the file. */
  evidence: CardView[];
}

const isEvidence = ({ kind }: CardView): boolean => kind === 'evidence';

/** What lies open is a layer of the room, so that the back key puts it away. */
const LAYER = 'found:';
const layerOf = ({ evidence: [card], place }: Finding): string => LAYER + (card ?? place).id;

/**
 * Looks closer at one place at a time. The words and the evidence are shown by this screen. Whatever else came of it is
 * presented once the finding has been put away, also when the player does that by leaving.
 */
export function useFinding() {
  const { layers, closeLayer } = useNav();
  const [finding, setFinding] = useState<Finding | null>(null);
  /** Its answer is on its way. While something is open, it waits for that to be put away. */
  const [target, setTarget] = useState<Target | null>(null);
  const openedAt = useRef(0);
  const untold = useRef<Outcome | null>(null);
  // A screen that is on its way out has nobody looking at it any more.
  const staying = useIsPresent();
  const here = useRef(false);
  const layer = finding ? layerOf(finding) : undefined;

  useEffect(() => {
    here.current = staying;
    return () => { here.current = false; };
  }, [staying]);

  const tellRest = useCallback((): Promise<void> => {
    const outcome = untold.current;
    untold.current = null;
    return present(outcome && { ...outcome, gained: outcome.gained.filter(card => !isEvidence(card)) }, { skipLines: true });
  }, []);
  useEffect(() => () => { void tellRest(); }, [tellRest]);

  // The page has been loaded again, or somebody went forward in the history: what lay here is in the file.
  const last = layers.at(-1), leftOver = !finding && last?.startsWith(LAYER) ? last : undefined;
  useEffect(() => { if (leftOver) closeLayer(leftOver); }, [leftOver, closeLayer]);

  function open(found: Finding | null): void {
    openedAt.current = performance.now();
    setTarget(null);
    setFinding(found);
  }

  async function ask(next: Target): Promise<void> {
    if (!('label' in next.place)) return open({ ...next, text: next.place.text, evidence: [] });
    const outcome = await act({ type: 'inspect', hotspotId: next.place.id });
    if (!here.current) return void present(outcome);
    untold.current = outcome;
    open(outcome && { ...next, text: outcome.lines.map(({ text }) => text).join(''), evidence: outcome.gained.filter(isEvidence) });
  }

  return {
    finding,
    /** The id of its layer. Whoever shows it opens that, and calls `goOn` once it has been closed. */
    layer,
    target,
    /** The tap that opened it may well have been the first of two. */
    isNew: () => finding !== null && performance.now() - openedAt.current < DOUBLE_TAP_MS,
    examine(next: Target): void {
      feedback('examine');
      setTarget(next);
      if (layer) closeLayer(layer);
      else void ask(next);
    },
    putAway(): void {
      if (layer) closeLayer(layer);
    },
    /** To the next piece from there, or to the next place. */
    async goOn(): Promise<void> {
      if (finding && finding.evidence.length > 1) return setFinding({ ...finding, evidence: finding.evidence.slice(1) });
      setFinding(null);
      await tellRest();
      if (target && here.current) await ask(target);
    },
  };
}
