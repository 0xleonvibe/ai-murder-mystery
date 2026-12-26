'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { CardTray, feedback, InkButton, preloadTear, spriteFor, Tied, type SpeechHandle } from '@/components/kit';
import { usePending } from '@/lib/client/case-store';
import { usePreload } from '@/lib/client/preload';
import type { DialogueLine, Emotion, Id } from '@/types/case';

import { AtHand } from '../finale/AtHand';
import { GoOn } from '../finale/GoOn';
import { HeadPlate } from '../finale/HeadPlate';
import { Opponent } from '../finale/Opponent';
import { Retort } from '../finale/Retort';
import { useWords } from '../finale/useWords';
import { useScore } from '../shell/useScore';
import { useView } from '../useView';
import { Brief } from './Brief';
import { Chances } from './Chances';
import { composure } from './composure';
import { Rebuttal } from './Rebuttal';
import './Showdown.css';
import type { StripHandle } from './Strip';
import { ThrownCard } from './ThrownCard';
import { TornRebuttal } from './TornRebuttal';
import { useDuel } from './useDuel';

/** What comes without a warning: the faces that go with a hit, a miss and the end, and the first cards in the hand. */
const SUDDEN: readonly Emotion[] = ['shock', 'smile', 'broken'];
const CARDS_AHEAD = 5;
/** How long the report is looked at once more, when nothing can be said against it any more. */
const LAST_LOOK_MS = 1300;

/**
 * 对决: the culprit fills the picture and covers the report with excuses, one round after the other. Every excuse has
 * to be torn with the right card, and there is light for three mistakes.
 */
export function Showdown() {
  const { roomId, assets, case: { theme }, evidence, statements, facts, showdown, suspects } = useView();
  const duel = useDuel();
  const { round, left, isTorn, ripping, isOver, thrown, reply: answered, missed } = duel;
  const pending = usePending();
  const [picked, setPicked] = useState<Id | null>(null);
  // In the end the report is taken away, and there is no confession before nothing is left on the table.
  const [isFiled, setFiled] = useState(false);
  const [isBare, setBare] = useState(false);
  const reply = isOver && !isBare ? null : answered;
  const [line, setLine] = useState<{ during: Id; speaker: DialogueLine['speaker']; face?: Emotion } | null>(null);
  const strips = useRef<StripHandle>(null);
  const retort = useRef<SpeechHandle>(null);
  const body = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLDivElement>(null);

  const opponentId = showdown?.opponentId ?? '';
  const cards = [...evidence, ...statements, ...facts];
  const inHand = thrown?.card.id ?? picked;
  const isListening = round !== null && !duel.heard && !isTorn && !ripping;
  // Everything on the table stays where it is until the pieces are gone.
  const isAnswering = duel.heard && !isTorn && !reply;

  const during = reply?.id ?? round?.roundId ?? '';
  const lost = round ? (round.round - (isTorn ? 0 : 1)) / round.totalRounds : 0;
  const now = line?.during === during ? line : null;
  // The culprit keeps the face while somebody else is talking.
  const asWritten = now?.face ?? (reply ? undefined : round?.rebuttal[0]?.emotion);
  const unsaid = isOver ? 'broken' : missed ? 'smile' : composure(lost);
  const emotion = ripping ? 'shock' : (isOver || missed) && !reply ? unsaid : (asWritten ?? unsaid);
  const onLine = ({ speaker, emotion: next }: DialogueLine) => setLine({ during, speaker, face: (speaker === opponentId ? next : undefined) ?? now?.face });

  useEffect(() => {
    if (!isOver) return;
    feedback('record', 'success');
    const timer = setTimeout(() => setFiled(true), LAST_LOOK_MS);
    return () => clearTimeout(timer);
  }, [isOver]);
  useScore(isOver ? null : left <= 1 ? 'tension' : 'showdown');
  useWords();
  useEffect(() => { preloadTear(theme).catch(() => {}); }, [theme]);
  usePreload(assets ? [
    ...SUDDEN.map(sudden => spriteFor(theme, assets.sprites[opponentId], sudden).src),
    ...evidence.slice(0, CARDS_AHEAD).map(({ id }) => assets.evidence[id]?.sm ?? '').filter(Boolean),
  ] : []);

  const answer = () => {
    const card = cards.find(({ id }) => id === picked);
    const from = tray.current?.querySelector('.card[data-selected]'), to = body.current?.closest('.sheet-body');
    if (!card || !from || !to) return;
    void duel.strike(card, from.getBoundingClientRect(), to.getBoundingClientRect());
    setPicked(null);
  };

  return (
    <div
      className="showdown"
      data-scene={isAnswering ? 'answer' : reply ? 'reply' : isOver ? 'over' : 'rebuttal'}
      data-played={thrown !== null || isTorn || missed || undefined}
      data-ripping={ripping || undefined}
    >
      <Opponent id={opponentId} emotion={emotion} speaking={isListening || (reply !== null && now?.speaker === opponentId)} near={lost} left={left} bare={isFiled} />

      <AnimatePresence onExitComplete={() => setBare(true)}>
        {!isFiled && (
          <motion.div
            key="brief"
            layout="position"
            exit={{ opacity: 0, transition: { duration: 0.22 } }}
            transition={{ duration: 0.5, ease: [0.16, 0.84, 0.28, 1] }}
            className="brief"
          >
            <Chances left={left} busy={pending && thrown?.fate === 'lying'} />
            <Brief
              round={round}
              bodyRef={body}
              struck={thrown?.fate === 'lying'}
              demand={(
                <div className="brief-demand" style={{ '--letters': round?.prompt.length ?? 1 } as CSSProperties} inert={!isAnswering || ripping || thrown !== null}>
                  <p><span className="kept">{round && <Tied text={round.prompt} />}</span></p>
                  <InkButton label="拍回去" onPress={answer} disabledReason={picked ? undefined : '先抽一张卡'} />
                </div>
              )}
            >
              {round && !isTorn && <Rebuttal key={round.roundId} ref={strips} lines={round.rebuttal} onLine={onLine} onHeard={duel.onHeard} />}
            </Brief>
          </motion.div>
        )}
      </AnimatePresence>

      {(isListening || reply) && <GoOn onPress={() => (reply ? retort : strips).current?.next()} />}

      <AnimatePresence mode="wait">
        {isAnswering && (
          <AtHand key="cards" label="手里的卡片" className="showdown-hand">
            <div ref={tray}>
              <CardTray
                cards={cards}
                selected={inHand ? [inHand] : []}
                onSelect={([id]) => setPicked(id ?? null)}
                filters
                memory={`${roomId}/showdown`}
                assets={assets?.evidence}
                used={cards.map(({ id }) => id).filter(duel.isTried)}
              />
            </div>
          </AtHand>
        )}
        {reply && (
          <AtHand key={reply.id} label={`${suspects.find(({ id }) => id === opponentId)?.name ?? ''}的回答`} className={isOver ? 'at-hand-alone' : 'showdown-retort'}>
            <Retort ref={retort} accusedId={opponentId} lines={reply.lines} onLine={onLine} onDone={duel.onAnswered} confession={isOver} />
          </AtHand>
        )}
      </AnimatePresence>

      {ripping && round && <TornRebuttal lines={round.rebuttal} over={body} onDone={duel.onRipped} />}
      {thrown && <ThrownCard thrown={thrown} asset={assets?.evidence[thrown.card.id]} onLanded={duel.onLanded} onGone={duel.onGone} />}
      <HeadPlate />
    </div>
  );
}
