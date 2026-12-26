'use client';

import { animate, AnimatePresence, motion, useIsPresent, useMotionValue, type PanInfo } from 'motion/react';
import { useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils';

import { BrassButton } from './BrassButton';
import { Icon } from './Icon';
import { Paper } from './Paper';
import { Rule } from './Rule';
import { ScrollFade } from './ScrollFade';
import { useStage } from './Stage';
import { useCover } from './useCover';
import { Words } from './Words';

interface PanelProps {
  /** Close button, tap outside, a pull at the title, Escape. The back key is handled by the navigation, which then sets `open`. */
  onClose: () => void;
  title: string;
  /** `paper` for what is read, `brass` for what is set. */
  surface?: 'paper' | 'brass';
  /** Stays at the lower edge while the rest scrolls. */
  footer?: ReactNode;
  /** On a phone on its side, too low for both, the footer stands beside the rest: a <CardTray>. */
  footerBeside?: boolean;
  className?: string;
  children: ReactNode;
}

/** Something on top of the screen. The screen underneath goes dark and is out of reach until it is closed. */
export function Layer({ open, ...panel }: PanelProps & { open: boolean }) {
  const { overlay } = useStage();
  return overlay && createPortal(<AnimatePresence>{open && <Panel {...panel} />}</AnimatePresence>, overlay);
}

const LEAVE = { duration: 0.22, ease: [0.6, 0, 0.9, 0.5] } as const;
/** Pulled this far (px), or let go this fast (px/s), it is closed. */
const FAR = 90, FAST = 500;

function Panel({ onClose, title, surface = 'paper', footer, footerBeside, className, children }: PanelProps) {
  const { layout, reducedMotion } = useStage();
  const edge = layout === 'tall' ? 'bottom' : 'right';
  const axis = edge === 'bottom' ? 'y' : 'x';
  const away = edge === 'bottom' ? 'translate(0%, 104%)' : 'translate(104%, 0%)';
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const pulled = useMotionValue(0);
  const present = useIsPresent();
  /** Once: on its way out it still takes taps, and a second one would close what lies underneath. */
  const close = () => { if (present) onClose(); };

  useCover(root, close, panel);

  const onPanEnd = (_: unknown, { offset, velocity }: PanInfo) => {
    if (offset[axis] > FAR || velocity[axis] > FAST) close();
    else animate(pulled, 0, reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 });
  };

  const inside = (
    <>
      <motion.header className="layer-head" onPanStart={() => pulled.stop()} onPan={(_, { offset }) => pulled.set(Math.max(0, offset[axis]))} onPanEnd={onPanEnd}>
        <h2 className="text-head"><Words text={title} /></h2>
        {surface === 'brass'
          ? <BrassButton icon="close" aria-label="关闭" onPress={close} />
          : <button type="button" aria-label="关闭" className="layer-close" onClick={close}><Icon name="close" /></button>}
        {surface === 'paper' && <Rule className="layer-rule" />}
      </motion.header>
      <ScrollFade className="layer-body">{children}</ScrollFade>
      {footer && <div className="layer-footer">{footer}</div>}
    </>
  );
  return (
    <div ref={root} className="layer" data-side={edge} data-footer-beside={footerBeside || undefined}>
      <motion.div className="layer-scrim" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: LEAVE }} transition={{ duration: 0.3 }} />
      <motion.section
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn('layer-panel', className)}
        initial={{ transform: away }}
        animate={{ transform: 'translate(0%, 0%)' }}
        exit={{ transform: away, transition: LEAVE }}
        transition={{ duration: 0.46, ease: [0.16, 0.84, 0.28, 1] }}
      >
        <motion.div className="layer-pulled" style={{ [axis]: pulled }}>
          {surface === 'paper' ? <Paper lift="high" className="layer-sheet">{inside}</Paper> : <div className="layer-sheet brass">{inside}</div>}
        </motion.div>
      </motion.section>
    </div>
  );
}
