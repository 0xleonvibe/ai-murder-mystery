'use client';

import { SheetHead } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { useCast } from '@/lib/client/classic/cast';
import { useRoom } from '@/lib/client/classic/store';
import type { RevealInfo } from '@/types/game';

import { Prose } from '../shell/Prose';
import { undecided } from './Verdict';

/** 真相: who, how and why, and what that makes of this player. */
export function Truth({ reveal }: { reveal: RevealInfo }) {
  const people = useCast();
  const nameOf = (id: string) => people.find(person => person.id === id)?.name ?? '';
  const { youVotedFor } = useRoom().room;
  const { youWereKiller, killerCharacterId, groupCorrect, accusedCharacterId } = reveal;
  const own = youWereKiller || !youVotedFor ? undefined : youVotedFor === killerCharacterId ? '你投对了。' : `你投的是${nameOf(youVotedFor)}。`;
  return (
    <article>
      <p className="printed"><Phrases text={[accusedCharacterId ? '' : undecided(reveal), resultOf(youWereKiller, groupCorrect), own].join('')} /></p>
      <SheetHead title={`凶手是${youWereKiller ? '你' : nameOf(killerCharacterId)}`} />
      <Part title="那天的事" text={reveal.truth} />
      <Part title="怎么做到的" text={reveal.murderMethod} />
      <Part title="为什么" text={reveal.motive} />
    </article>
  );
}

function resultOf(youWereKiller: boolean, caught: boolean): string {
  if (youWereKiller) return caught ? '你输了。大家认出了你。' : '你赢了。没有人能指认你。';
  return caught ? '你们赢了。' : '凶手脱身了，你们输了。';
}

function Part({ title, text }: { title: string; text: string }) {
  if (!text.trim()) return null;
  return <section className="mt-4"><h2 className="printed">{title}</h2><Prose text={text} /></section>;
}
