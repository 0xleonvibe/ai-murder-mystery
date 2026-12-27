'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';

import { bringIntoView, Rule, Sheet, Stub, Stubs, Tied, useCover, useStage, Words } from '@/components/kit';
import { act } from '@/lib/client/case-store';
import { useHold, useOwnLines } from '@/lib/client/moments';
import { readStored, writeStored } from '@/lib/client/storage';
import { cn } from '@/lib/utils';
import type { EvidenceView, Id } from '@/types/case';

import { useView } from '../useView';
import { Finding } from './closeup/Finding';
import type { Handling } from './closeup/handling';
import { ReadablePage } from './closeup/ReadablePage';
import { Specimen } from './closeup/Specimen';
import './closeup/closeup.css';

interface Ways {
  onClose: () => void;
  /** Right after a find: it is not put back, but goes into the file. */
  onFile?: () => void;
}

/** A piece of evidence in the hand: turn it, look closer, read it. Used by the file and right after a find. */
export function EvidenceCloseUp({ evidenceId, ...ways }: Ways & { evidenceId: Id | null }) {
  const { overlay } = useStage();
  const evidence = useView().evidence.find(card => card.id === evidenceId);
  return overlay && createPortal(<AnimatePresence>{evidence && <CloseUp key={evidence.id} evidence={evidence} {...ways} />}</AnimatePresence>, overlay);
}

/** Whether the player has found out that things can be turned. */
const HINT_KEY = 'mm:turned-evidence';

function CloseUp({ evidence, onClose, onFile }: Ways & { evidence: EvidenceView }) {
  const { points } = evidence;
  const asset = useView().assets?.evidence[evidence.id];
  const root = useRef<HTMLDivElement>(null), eyelet = useRef<HTMLElement>(null);
  const [reading, setReading] = useState(Boolean(evidence.document));
  const [handling, setHandling] = useState<Handling | null>(null);
  const [near, setNear] = useState(false), [back, setBack] = useState(false);
  const [opened, setOpened] = useState<Id | null>(null);
  /** The detail that was written on the tag last. */
  const [noted, setNoted] = useState<Id | null>(null);
  const [finding, setFinding] = useOwnLines();
  const [hint, setHint] = useState(() => readStored(HINT_KEY) !== true);

  const putAside = useCallback(() => {
    setOpened(null);
    setFinding(null);
  }, [setFinding]);
  const onMoved = useCallback(() => {
    putAside();
    setHint(false);
    writeStored(HINT_KEY, true);
  }, [putAside]);

  const look = async (id: Id) => {
    if (id === opened) return; // tapped twice
    setFinding(null);
    setOpened(id);
    if (points.find(point => point.id === id)?.text !== undefined) return;
    const outcome = await act({ type: 'examine', pointId: id });
    // What was found is shown even if the thing has been moved since. After a refusal there is nothing to show.
    setOpened(now => (outcome ? id : now === id ? null : now));
    setFinding(outcome);
  };
  const stepBack = () => {
    putAside();
    handling?.retreat();
  };

  useCover(root, () => { if (opened || near) stepBack(); else onClose(); });
  useHold(true);
  useTagSize(root, eyelet);

  const point = points.find(({ id }) => id === opened);
  const found = points.filter(({ id, text }) => text !== undefined && id !== opened);
  const writeDown = () => {
    setNoted(opened);
    if (reading) putAside();
    else stepBack();
  };
  const note = point && <Finding key={point.id} label={point.label} text={point.text} fresh={finding !== null} onDone={writeDown} />;
  return (
    <motion.div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={evidence.title}
      tabIndex={-1}
      className="closeup"
      data-near={(near && !reading) || undefined}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
      transition={{ duration: 0.28 }}
    >
      {reading
        ? <ReadablePage evidence={evidence} opened={opened} note={note} onOpen={look} eyelet={eyelet} />
        : (
          <Specimen
            evidence={evidence}
            asset={asset}
            opened={opened}
            note={note}
            onOpen={look}
            onMoved={onMoved}
            onNear={setNear}
            onSide={setBack}
            handling={handling}
            onHandling={setHandling}
            eyelet={eyelet}
          />
        )}
      <Sheet
        stock="kraft"
        label="说明"
        eyeletRef={eyelet}
        className="closeup-tag"
        footer={(
          <Stubs>
            {!reading && <Stub label={near ? '拿远些' : '凑近看'} onPress={() => { if (near) stepBack(); else handling?.approach(); }} />}
            {!reading && evidence.category === 'photo' && <Stub label={back ? '翻回正面' : '翻到背面'} onPress={() => { putAside(); handling?.turnOver(); }} />}
            {evidence.document && <Stub label={reading ? '看原件' : '读内容'} onPress={() => { putAside(); setNear(false); setReading(!reading); }} />}
            {onFile ? <Stub label="收进卷宗" tone="zhu" onPress={onFile} /> : <Stub label="放回去" onPress={onClose} />}
          </Stubs>
        )}
      >
        <h2 className={cn('closeup-title woodtype', [...evidence.title].length > 8 ? 'text-head' : 'text-title')}><Words text={evidence.title} /></h2>
        {/* Above the text: at the end of it nobody with a small screen would see it. */}
        {hint && !reading && <p className="mt-1 text-center text-small font-semibold text-ink-soft">拖着它能转，连点两下能凑近看。</p>}
        <p className="mt-2 text-body font-semibold whitespace-pre-line"><Tied text={evidence.text} /></p>
        {found.length > 0 && (
          <dl className="mt-3 grid gap-2">
            <Rule />
            {found.map(({ id, label, text }) => (
              <div key={id} ref={id === noted ? toLastNote : undefined} className={id === noted ? 'just-noted' : undefined}>
                <dt className="printed">{label}</dt>
                <dd className="text-body font-semibold">{text && <Tied text={text} />}</dd>
              </div>
            ))}
          </dl>
        )}
      </Sheet>
    </motion.div>
  );
}

/** A small tag may have to be pushed up to show what was written on it. */
const toLastNote = (note: HTMLElement | null) => bringIntoView(note);

/** The tag is as high as its text. The thing has to stay clear of it, and a chit covers it. */
function useTagSize(root: RefObject<HTMLElement | null>, eyelet: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const tag = eyelet.current?.closest<HTMLElement>('.closeup-tag');
    if (!tag) return;
    const observer = new ResizeObserver(() => {
      root.current?.style.setProperty('--tag-width', `${tag.offsetWidth}px`);
      root.current?.style.setProperty('--tag-height', `${tag.offsetHeight}px`);
    });
    observer.observe(tag);
    return () => observer.disconnect();
  }, [root, eyelet]);
}
