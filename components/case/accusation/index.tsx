'use client';

import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useEffect, useRef, useState, type RefObject } from 'react';

import { Art, Lamp, PlateKey, Sprite, useStage } from '@/components/kit';
import { act, usePending } from '@/lib/client/case-store';
import { present } from '@/lib/client/moments';
import { hostOf, selfOf } from '@/lib/client/view';
import type { Id } from '@/types/case';

import '../finale/arriving.css';
import { AtHand } from '../finale/AtHand';
import { HeadPlate } from '../finale/HeadPlate';
import { NameSeal } from '../finale/NameSeal';
import { useFocusOnArrival } from '../finale/useFocusOnArrival';
import { useWords } from '../finale/useWords';
import { useView } from '../useView';
import './Accusation.css';
import { Choices } from './Choices';
import { Deputy } from './Deputy';
import { blankLabels, BLANKS, nextBlank, saveDraft, savedDraft, type Blank, type Draft } from './draft';
import { Petition } from './Petition';
import { PhotoFlight } from './PhotoFlight';
import { SealBar } from './SealBar';
import { SealTool } from './SealTool';
import { useWayBack } from './useWayBack';

/** The impression is looked at before the paper goes in. */
const SEALED_MS = 1100;

/**
 * 结案呈文: three blanks filled in one after the other, then sealed by the host. The accused is there all the time: a
 * figure in the dark until somebody is named.
 */
export function Accusation() {
  const { roomId, assets, case: { theme }, suspects, detectives, accusationForm } = useView();
  const { layout } = useStage();
  const pending = usePending();
  const [draft, setDraft] = useState<Draft>(() => savedDraft(roomId, accusationForm));
  const [open, setOpen] = useState<Blank | null>(() => nextBlank(draft));
  const [flight, setFlight] = useState<{ id: Id; print: HTMLElement; to: DOMRect } | null>(null);
  const [charging, setCharging] = useState(false);
  const [sealed, setSealed] = useState(false);
  const frame = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLButtonElement>(null);
  useWords();

  const mayDecide = selfOf(detectives)?.isHost;
  const signature = hostOf(detectives)?.name ?? '';
  const accused = suspects.find(({ id }) => id === draft.culprit);
  const figure = accused && assets?.sprites[accused.id];
  const room = accused && assets?.scenes[accused.homeSceneId];
  const backdrop = room ?? assets?.keyart;

  const fill = (blank: Blank, id: Id) => {
    const next = { ...draft, [blank]: id };
    setDraft(next);
    saveDraft(roomId, next);
    setOpen(nextBlank(next));
  };
  const pick = (blank: Blank, id: Id, from: HTMLElement) => {
    if (blank !== 'culprit' || id === draft.culprit) fill(blank, id);
    else if (frame.current && !flight) setFlight({ id, print: from, to: frame.current.getBoundingClientRect() });
  };

  // Sent only when the seal has been seen: the answer closes the curtain at once.
  const { culprit, method, motive } = draft;
  useEffect(() => {
    if (!sealed || !culprit || !method || !motive) return;
    const timer = setTimeout(async () => {
      const outcome = await act({ type: 'accuse', culpritId: culprit, methodId: method, motiveId: motive });
      if (outcome) void present(outcome);
      else setSealed(false);
    }, SEALED_MS);
    return () => clearTimeout(timer);
  }, [sealed, culprit, method, motive]);

  const withdraw = async () => void present(await act({ type: 'withdraw' }));
  useWayBack(mayDecide && !sealed ? withdraw : undefined);

  const empty = BLANKS.filter(blank => !draft[blank]).map(blank => blankLabels(theme)[blank]);
  const choosing = open !== null && !sealed;
  const conclusion = mayDecide
    ? <SealBar ref={bar} empty={empty} sealed={sealed} onCharge={setCharging} onSealed={() => setSealed(true)} />
    : <Deputy />;
  return (
    <div className="accusation" data-faceless={!figure || undefined} data-charging={charging || undefined} data-sealed={sealed || undefined}>
      {backdrop && <Art asset={backdrop} blur={Boolean(room)} dim={room ? 0.3 : 0.5} />}
      <Sprite sprites={figure} emotion="guarded" dim={charging || sealed ? 0 : 0.34} align="aside" className="accusation-figure" />
      <i aria-hidden className="accusation-hush" />
      <div className="accusation-desk">
        {/* The form moves up or down as well when something below it has gone. */}
        <LayoutGroup>
          <motion.div layout="position" className="accusation-page" transition={{ duration: 0.46, ease: [0.16, 0.84, 0.28, 1] }}>
            <Petition
              draft={draft}
              open={open}
              onOpen={blank => setOpen(now => (now === blank && empty.length === 0 ? null : blank))}
              frameRef={frame}
              arriving={flight?.id}
              signature={signature}
              folded={choosing && layout === 'tall'}
              readOnly={sealed}
              seal={(
                <span className="seal-spot">
                  {sealed ? <NameSeal name={signature} /> : <SealPlace holder={mayDecide ? undefined : signature} />}
                  <SealTool />
                </span>
              )}
              footer={layout !== 'short' && conclusion}
            />
            {sealed && pending && <span className="accusation-lamp"><Lamp size="100%" busy label="正在送呈" /></span>}
          </motion.div>
          <AnimatePresence mode="wait">
            {choosing && <Choices key={open} blank={open} draft={draft} taken={flight?.id} onPick={(id, from) => pick(open, id, from)} />}
            {!choosing && !sealed && (layout === 'short'
              ? <AtHand key="conclusion" label="落印" className="accusation-conclusion">{conclusion}</AtHand>
              : <Onward key="onward" to={bar} />)}
          </AnimatePresence>
        </LayoutGroup>
      </div>
      {flight && <PhotoFlight print={flight.print} to={flight.to} onLanded={() => { fill('culprit', flight.id); setFlight(null); }} />}
      <HeadPlate>
        {mayDecide && !sealed && <PlateKey className="arriving" label="回去再查" onPress={() => void withdraw()} />}
      </HeadPlate>
    </div>
  );
}

/** Shows nothing. When the last slip has been taken away, a keyboard goes on at the seal. */
function Onward({ to }: { to: RefObject<HTMLElement | null> }) {
  useFocusOnArrival(to);
  return null;
}

/** The printed square beside the signature. Whoever does not have the seal reads who does. */
function SealPlace({ holder }: { holder?: string }) {
  if (holder === undefined) return <span className="seal-empty dashed">印</span>;
  // The full name stands beside it, and there is not much room in the square.
  return <span className="seal-empty dashed" data-words><span>由{holder.length > 6 ? '房主' : holder}</span><span>落印</span></span>;
}
