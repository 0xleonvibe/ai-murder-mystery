'use client';

import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from 'react';

import { audio, type SfxName } from '@/lib/client/audio';
import { haptic } from '@/lib/client/haptics';
import { usePress } from '@/lib/client/use-press';
import { cn } from '@/lib/utils';

import { feedback } from './feedback';
import { useStage } from './Stage';

/** A seal that is held down: a finger has come, it stays, and the ink has taken. */
export type HoldPhase = 'up' | 'touched' | 'held' | 'done';

interface InkButtonProps {
  label: string;
  note?: string;
  onPress: () => void;
  /** The button is a seal: it has to be held down until the ink has taken. `ms` says how long that is. */
  hold?: boolean | { ms: number };
  /** With `hold`: for whatever moves along with it. */
  onCharge?: (phase: HoldPhase) => void;
  /** What is heard when it is done. */
  sound?: SfxName;
  /** Set = not available. A tap shows this text. */
  disabledReason?: string;
  ref?: Ref<HTMLButtonElement>;
  className?: string;
}

/** After the 450 ms that make a press a long one. */
const INKING_MS = 650;
/** To whoever only taps it, or lets go too early. */
const HOW_TO_HOLD = '按住别放，等印泥吃满';

/** What is heard and felt while it is held: closer together from beat to beat, and from soft sounds to hard ones. */
function beatsOf(duration: number): { at: number; sound: SfxName }[] {
  const beats: { at: number; sound: SfxName }[] = [];
  for (let at = 0, gap = 220; at < duration - 30; at += gap, gap *= 0.87) {
    const way = at / duration;
    beats.push({ at, sound: way < 0.3 ? 'type' : way < 0.65 ? 'tap' : way < 0.88 ? 'lamp' : 'present' });
  }
  return beats;
}

/** The vermilion block: the one move on a screen that cannot be taken back. */
export function InkButton({ label, note, onPress, hold = false, onCharge, sound = 'confirm', disabledReason, ref, className }: InkButtonProps) {
  const { remark } = useStage();
  const [phase, setPhase] = useState<HoldPhase>('up');
  const pressed = useRef<HTMLElement>(null);
  const disabled = disabledReason !== undefined;
  const inking = typeof hold === 'object' ? hold.ms : INKING_MS;

  const enter = (next: HoldPhase) => {
    setPhase(next);
    onCharge?.(next);
  };
  const commit = () => {
    feedback(sound, hold ? 'heavy' : 'tap');
    onPress();
  };
  const print = useEffectEvent(() => {
    if (disabled) return;
    enter('done');
    commit();
  });
  useEffect(() => {
    if (phase !== 'held') return;
    const timers = beatsOf(inking).map(beat => setTimeout(() => { audio.play(beat.sound); haptic('tap'); }, beat.at));
    timers.push(setTimeout(() => print(), inking));
    return () => timers.forEach(clearTimeout);
  }, [phase, inking]);

  const press = usePress({
    onTap: event => {
      if (disabled) {
        feedback('locked', 'warning');
        remark(disabledReason, event.currentTarget);
      } else if (hold && event.detail > 0) remark(HOW_TO_HOLD, event.currentTarget); // 0 = keyboard or screen reader, where nothing can be held down
      else commit();
    },
    onHoldStart: hold && !disabled ? () => enter('held') : undefined,
    onHoldEnd: () => {
      if (phase !== 'held') return;
      enter('up');
      feedback('back', 'warning');
      if (pressed.current) remark(HOW_TO_HOLD, pressed.current);
    },
  });
  // The first touch is answered here and not by :active, which Chrome on Android grants only after 100 ms.
  const seal = hold && {
    'data-press': phase,
    style: { '--inking': `${inking}ms` } as CSSProperties,
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      press.onPointerDown(event);
      if (disabled || !event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pressed.current = event.currentTarget;
      enter('touched');
      feedback('tap');
    },
    onLostPointerCapture: () => enter('up'),
  };

  return (
    <button ref={ref} type="button" className={cn('ink-button', className)} aria-disabled={disabled || undefined} {...press} {...seal}>
      <i className="zhu-block">{hold && <i className="ink-wet" />}</i>
      <span className="ink-button-label">{label}</span>
      {note && <span className="ink-button-note">{note}</span>}
    </button>
  );
}
