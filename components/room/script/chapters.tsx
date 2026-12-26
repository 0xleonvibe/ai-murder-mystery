'use client';

import { Fragment, type ReactNode } from 'react';

import { leaveAtTop, SheetHead, Words } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { useCast } from '@/lib/client/classic/cast';
import { testimonyOf } from '@/lib/scenarios/testimony';
import type { Character } from '@/types/game';

import { Face } from '../cast/Face';
import { Prose } from '../shell/Prose';
import './script.css';

export const CHAPTERS = [
  { id: 'life', label: '身世' },
  { id: 'night', label: '口供' },
  { id: 'aims', label: '目标' },
  { id: 'others', label: '旁人' },
] as const;
export type ChapterId = (typeof CHAPTERS)[number]['id'];

export function Chapter({ id, character }: { id: ChapterId; character: Character }) {
  return <Page key={id} character={character}>{CONTENT[id](character)}</Page>;
}

/** All of it in one go: once the game is over there is nothing to hide. */
export function WholeScript({ character }: { character: Character }) {
  return <Page character={character}>{CHAPTERS.map(({ id }) => <Fragment key={id}>{CONTENT[id](character)}</Fragment>)}</Page>;
}

function Page({ character, children }: { character: Character; children: ReactNode }) {
  return (
    <article ref={leaveAtTop} className="classic-chapter">
      <SheetHead title={character.name} note={`${character.occupation}，${character.age} 岁`} className="mb-0" />
      {children}
    </article>
  );
}

const CONTENT: Record<ChapterId, (character: Character) => ReactNode> = {
  life: ({ isKiller, publicInfo, privateScript, personality, speakingStyle }) => (
    <>
      <Lot isCulprit={isKiller} />
      <Part title="只有你知道的">{privateScript}</Part>
      <Part title="大家都知道的">{publicInfo}</Part>
      <Part title="你这个人">{personality}</Part>
      <Part title="说话的样子">{speakingStyle}</Part>
    </>
  ),
  night: character => (
    <>
      <Part title="案发时你在哪，对外这么说">{character.alibi.claimed}</Part>
      <Part title="实际上">{character.alibi.truth}</Part>
      {testimonyOf(character).map(({ title, lines }) => <List key={title} title={title} items={lines.map(text => ({ text }))} />)}
    </>
  ),
  aims: ({ objectives, secrets }) => (
    <>
      <List title="你要做到" items={objectives.map(({ description, type, isSecret }) => ({ text: description, note: [type === 'primary' && '最要紧', isSecret && '别说出去'].filter(Boolean).join('，') }))} />
      <List title="别让人知道" items={secrets.map(text => ({ text }))} />
    </>
  ),
  others: character => <Others character={character} />,
};

/** Whether it was this one. On its own, since the story of the script may not say it in so many words. */
function Lot({ isCulprit }: { isCulprit: boolean }) {
  return (
    <section className="classic-chapter-lot" data-culprit={isCulprit || undefined}>
      <b className="woodtype text-head">{isCulprit ? '你就是凶手。' : '你不是凶手。'}</b>
      <p><Phrases text={isCulprit ? '别让人认出来。投票时没被指认，就算你赢。' : '凶手在别人中间。投票时指认对了，就算你们赢。'} /></p>
    </section>
  );
}

function Part({ title, children }: { title: string; children: string }) {
  if (!children.trim()) return null;
  return (
    <section>
      <h2 className="printed"><Phrases text={title} /></h2>
      <Prose text={children} />
    </section>
  );
}

function List({ title, items }: { title: string; items: { text: string; note?: string }[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="printed"><Phrases text={title} /></h2>
      <ol className="classic-chapter-list">
        {items.map(({ text, note }, i) => <li key={i}><Prose text={text} />{note && <small>{note}</small>}</li>)}
      </ol>
    </section>
  );
}

function Others({ character }: { character: Character }) {
  const people = useCast();
  return people.filter(person => person.id !== character.id).map(person => {
    const relation = character.relationships.find(({ characterId }) => characterId === person.id);
    return (
      <section key={person.id} className="classic-chapter-other">
        <Face person={person} />
        <div>
          <h2 className="text-label font-black">{person.name}<small><Words text={person.title} /></small></h2>
          {relation?.privateRelation && <Prose text={relation.privateRelation} />}
          {relation?.publicRelation && <Prose className="text-ink-soft" lead={<span className="printed">外人看来 </span>} text={relation.publicRelation} />}
          {!relation && <Prose className="text-ink-soft" text="剧本里没提你们的关系。" />}
        </div>
      </section>
    );
  });
}
