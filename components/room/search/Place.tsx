'use client';

import { animate, AnimatePresence, useMotionValue } from 'motion/react';
import { useEffect, useRef, useState, type RefObject } from 'react';

import { Cord, InkButton, LampBeam, Pin, Sheet, SheetHead, Stub, Stubs, useStage, Words } from '@/components/kit';
import { audio } from '@/lib/client/audio';
import { cluesOf, isSecret } from '@/lib/client/classic/clues';
import { readClue } from '@/lib/client/classic/messages';
import { useSections } from '@/lib/client/classic/nav';
import { search, useRoom } from '@/lib/client/classic/store';
import { wait } from '@/lib/math';
import type { ClueView } from '@/types/game';

import { ClueText } from '../file/ClueText';
import { LaidOut } from '../file/LaidOut';
import { Backdrop } from '../shell/Backdrop';
import { Picture } from '../shell/Picture';
import { Prose } from '../shell/Prose';
import { Chances } from './Search';
import './search.css';

const SPENT = '这一轮的次数用完了';
/** The light goes over the whole place at least once, however fast the answer comes. */
const SWEEP_MS = 1500;
/** Where the things were that the tags are tied to, in percent of the room beside the page. */
const SPOTS = [[42, 56], [64, 38], [24, 42], [54, 70]];

/** One place: what it looks like, and what turns up when the lamp goes over it. */
export function Place({ placeId }: { placeId: string }) {
  const view = useRoom();
  const { room, scenario } = view;
  const { layout } = useStage();
  const { goHome, openLayer } = useSections();
  const place = scenario.locations.find(({ id }) => id === placeId);
  const searched = room.yourSearches.includes(placeId);
  const [searching, setSearching] = useState(false);
  /** The light has just been all over it, for nothing. */
  const [inVain, setInVain] = useState(false);
  /** Tags that still have to be read, the first of them on top. */
  const [finds, setFinds] = useState<readonly ClueView[]>([]);
  if (!place) return null;

  const { picture } = place;
  const left = Math.max(0, room.investigationBudget - room.yourSearches.length);
  const clues = cluesOf(view).filter(clue => clue.foundAt === place.name);

  const look = async () => {
    audio.play('lamp');
    setSearching(true);
    const [found] = await Promise.all([search(placeId), wait(SWEEP_MS)]);
    setSearching(false);
    setInVain(found?.length === 0);
    if (found) setFinds(found);
  };

  return (
    <>
      <Picture>
        {/* On an upright screen the view ends above the page. What is below it belongs to the same place. */}
        {picture && layout === 'tall' && <Backdrop asset={picture} blur dim={0.45} />}
        <div className="classic-place-view">
          <Backdrop asset={picture} dim={0.06} />
          <Sweep active={searching} />
        </div>
      </Picture>
      <AnimatePresence>
        {finds.length > 0 ? (
          <Found key={finds[0].id} clue={finds[0]} at={SPOTS[finds.length % SPOTS.length]} left={finds.length - 1} onDone={() => setFinds(finds.slice(1))} />
        ) : !searching && (
          <Sheet
            key="place"
            label={place.name}
            footer={
              <div className="classic-place-moves">
                {!searched && <InkButton className="classic-place-seal" label="搜这里" note={left ? '搜一处，少一次' : undefined} disabledReason={left ? undefined : SPENT} onPress={() => void look()} />}
                <Stubs className="classic-place-stubs">
                  {searched && scenario.cluesLeadOn && <Stub label="再搜一遍" note="也要用掉一次" disabledReason={left ? undefined : SPENT} onPress={() => void look()} />}
                  <Stub label="换个地方" onPress={goHome} />
                </Stubs>
              </div>
            }
          >
            <p className="classic-search-left"><span className="printed">还能搜</span><Chances left={left} of={room.investigationBudget} /></p>
            <SheetHead title={place.name} />
            {searched && (inVain || !clues.length) && <p className="mb-3 text-body font-bold text-print-type">灯照过一遍，没有新东西。</p>}
            {/* In front of the description: on a phone nobody would look for them below it. */}
            {clues.length > 0 && (
              <section className="mb-5 grid gap-3">
                <h2 className="printed">在这里找到的</h2>
                {clues.map(clue => <LaidOut key={clue.id} clue={readClue(clue)} note={isSecret(view, clue.id) ? '只有你知道' : '大家都知道'} onPress={() => openLayer(`clue:${clue.id}`)} />)}
              </section>
            )}
            <Prose text={place.description} />
          </Sheet>
        )}
      </AnimatePresence>
    </>
  );
}

/** A light that wanders over the picture. */
function Sweep({ active }: { active: boolean }) {
  const { reducedMotion } = useStage();
  const box = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0), y = useMotionValue(0);
  useEffect(() => {
    const element = box.current;
    if (!active || !element) return;
    const { offsetWidth: width, offsetHeight: height } = element;
    if (reducedMotion) {
      x.set(width * .4);
      y.set(height * .45);
      return;
    }
    const wander = { duration: SWEEP_MS / 1000 * 1.35, ease: 'easeInOut', repeat: Infinity, repeatType: 'mirror' } as const;
    const moves = [animate(x, [.1, .34, .52, .3, .6].map(at => at * width), wander), animate(y, [.6, .34, .56, .74, .3].map(at => at * height), wander)];
    return () => moves.forEach(move => move.stop());
  }, [active, reducedMotion, x, y]);
  return <div ref={box} className="absolute inset-0"><LampBeam active={active} x={x} y={y} /></div>;
}

interface FoundProps {
  clue: ClueView;
  at: number[];
  /** How many more there are. */
  left: number;
  onDone: () => void;
}

/** 证物标签: tied to where it was found. */
function Found({ clue, at: [x, y], left, onDone }: FoundProps) {
  const pin = useRef<HTMLElement>(null), eyelet = useRef<HTMLElement>(null);
  useEffect(() => { audio.play('evidence'); }, []);
  const { title, text, picture } = readClue(clue);
  return (
    <>
      <div className="classic-found-in"><i style={{ left: `${x}%`, top: `${y}%` }}><Pin ref={pin} /></i></div>
      <Sheet stock="kraft" label={title} eyeletRef={eyelet} footer={<Stubs><Stub label={left ? `收好，还有 ${left} 件` : '收进案卷'} onPress={onDone} /></Stubs>}>
        <h2 className="woodtype classic-clue-title"><Words text={title} /></h2>
        <ClueText text={text} picture={picture} note={clue.type === 'private' ? '只有你知道。讨论的时候可以拿出来。' : '在座的人都看见了。'} />
      </Sheet>
      <Cord from={pin as RefObject<HTMLElement | null>} to={eyelet as RefObject<HTMLElement | null>} />
    </>
  );
}
