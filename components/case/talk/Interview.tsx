'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Art, BrassButton, preloadTear, Sheet, Sprite, Stitches, type SpeechHandle } from '@/components/kit';
import { useBackKey, useNav } from '@/lib/client/nav';
import { usePreload } from '@/lib/client/preload';
import { useKeyboardInset } from '@/lib/client/use-keyboard-inset';
import type { Id } from '@/types/case';

import { useSettled } from '../shell/useSettled';
import { useView } from '../useView';
import { Actions, Confronting, Showing } from './Actions';
import { AskLine } from './AskLine';
import { Claims } from './Claims';
import { Filed } from './Filed';
import { Hand } from './Hand';
import { Head } from './Head';
import './Interview.css';
import { limitsOf } from './limits';
import { cardsOf, hasNews, triedOn, wordsOf } from './lines';
import { Record } from './Record';
import { Shown } from './Shown';
import { Thread } from './Thread';
import { Topics } from './Topics';
import { Transcript } from './Transcript';
import { useConfrontation } from './useConfrontation';
import { useConversation } from './useConversation';
import { useKeyboardPath } from './useKeyboardPath';
import { useListening } from './useListening';
import { usePanel, type Panel } from './usePanel';
import { pronoun } from './words';

/** More cards than that are easier to find by kind. */
const MANY_CARDS = 6;

/** Whoever taps on through the text taps once too often. What has only just appeared cannot be meant. */
const TOO_SOON_MS = 350;

/** 问话: one person, face to face, and the page on which every word is taken down. */
export function Interview({ characterId }: { characterId: Id }) {
  const latest = useView();
  // What a move has led to is seen when it has been played, not when the server answers.
  const view = useSettled(latest);
  const { go, layers, openLayer, closeLayer } = useNav();
  const typing = useKeyboardInset() > 0;
  const talk = useConversation(characterId, view);
  const { past, exchange, at, speaking } = talk.page;
  const person = view.suspects.find(({ id }) => id === characterId)!;
  const { assets, case: { theme } } = view;

  const root = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLDivElement>(null), pin = useRef<HTMLElement>(null), line = useRef<HTMLInputElement>(null);
  const speech = useRef<SpeechHandle>(null);
  const heardAt = useRef(0);
  const [sealed, setSealed] = useState<Id[]>([]);

  const { open, shown, claim, holding, card, toggle, close, pickClaim, drawCard } = usePanel(root, view, person, speaking);
  const duel = useConfrontation(characterId, talk, { tray, pin });
  const listening = useListening(speech);
  const them = pronoun(person), limits = limitsOf(view, person), tried = triedOn(person, claim?.id);
  const cards = cardsOf(view), many = cards.length > MANY_CARDS;

  const sprites = assets?.sprites[characterId], place = assets?.scenes[person.homeSceneId];
  usePreload(Object.values(sprites ?? {}).map(({ src }) => src));
  // Without these pictures the <Tear> tries again itself.
  useEffect(() => { preloadTear(theme).catch(() => {}); }, [theme]);

  const next = speaking ? content : open === 'ask' ? line : holding && !card ? tray : shown && !card ? content : foot;
  useKeyboardPath(next, speaking || card ? 'last' : 'first', `${exchange?.id} ${exchange?.lines.some(({ text }) => text)} ${at}`);

  // What is being said is the first thing to go back from, unless something else lies on top of the screen.
  useBackKey(speaking && layers.at(-1) === open ? () => { if (speech.current) speech.current.next(); else go('talk'); } : undefined);

  function pick(what: Panel) {
    if (what !== 'ask') return toggle(what);
    // Safari only brings up the keyboard for a field that gets the focus within the tap itself.
    flushSync(() => toggle(what));
    line.current?.focus();
  }

  function finish() {
    heardAt.current = performance.now();
    talk.finish();
    // The first words were only a greeting. Now it is the player's turn.
    if (!past.length) toggle('topics');
  }

  /** A tap on the picture, while nobody speaks: on with it. It never puts anything away, some tap once too often. */
  function onPicture() {
    if (speaking) return;
    if (typing) line.current?.blur();
    else if (!open) toggle('topics');
  }

  const ways = open === 'ask' ? <AskLine ref={line} person={characterId} busy={speaking} onAsk={talk.askFreely} onClose={() => close('ask')} />
    : claim ? (
      <Confronting
        card={card}
        tried={tried}
        limit={limits.confront}
        inert={duel.running}
        onLeave={() => pickClaim(undefined)}
        onConfront={drawn => void duel.confront({ claim, card: drawn }, again => (again ? drawCard(undefined) : close('break')))}
      />
    ) : shown === 'show' ? (
      <Showing
        them={them}
        card={card}
        onLeave={() => close('show')}
        onShow={drawn => {
          close('show');
          void talk.show(drawn);
        }}
      />
    ) : <Actions person={person} limits={limits} open={open} dim={speaking} onPick={pick} />;

  return (
    <div
      ref={root}
      className="talk"
      data-typing={typing || undefined}
      data-panel={shown}
      data-holding={holding ? (many ? 'many' : 'few') : undefined}
      onClickCapture={event => { if (performance.now() - heardAt.current < TOO_SOON_MS) event.stopPropagation(); }}
      {...(speaking && listening)}
    >
      {place && <Art asset={place} blur />}
      <Sprite sprites={sprites} emotion={talk.face} align="aside" speaking={speaking && exchange?.lines[at]?.speaker === characterId} className="talk-figure" />
      <div aria-hidden className="talk-picture" onClick={onPicture} />
      <BrassButton icon="back" aria-label="换个人问" className="talk-back" onPress={() => go('talk')} />

      <Sheet
        label={`${person.name}的询问笔录`}
        className="talk-sheet"
        binding={<div className="talk-binding"><span className="printed">心防</span><Stitches broken={person.cracks} /></div>}
        footer={<div ref={foot} className="talk-foot" inert={speaking && open !== 'ask'}>{ways}</div>}
      >
        <div className="talk-page" inert={duel.running}>
          <Head
            person={person}
            news={hasNews(view, characterId, past)}
            onOpen={() => {
              talk.catchUp();
              openLayer('record');
            }}
          />
          <div ref={content} className="contents">
            {shown === 'topics' ? <Topics person={person} onAsk={talk.ask} />
              : shown === 'show' ? <Shown card={card} them={them} />
              : shown === 'break' ? <Claims words={wordsOf(view, characterId)} chosen={claim?.id} pin={pin} onChoose={pickClaim} />
              : <Transcript page={talk.page} speech={speech} onLine={talk.onLine} onRecord={id => setSealed(ids => [...ids, id])} onDone={finish} />}
          </div>
        </div>
      </Sheet>

      <Hand
        ref={tray}
        open={holding}
        inert={duel.running}
        cards={cards.filter(({ id }) => id !== claim?.id)}
        filters={many}
        drawn={card?.id}
        used={claim ? tried.wrong : person.shown}
        onDraw={drawCard}
      />
      {claim && !duel.running && <Thread pin={pin} tray={tray} card={card?.id} taut={!card || !tried.wrong.includes(card.id)} />}

      {latest.statements.filter(({ id }) => sealed.includes(id)).map(word => (
        <Filed key={word.id} statement={word} onDone={() => setSealed(ids => ids.filter(id => id !== word.id))} />
      ))}
      <Record person={characterId} open={layers.includes('record')} onClose={() => closeLayer('record')} />
    </div>
  );
}
