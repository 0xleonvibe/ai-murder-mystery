'use client';

import { Fragment, type ReactNode } from 'react';

import { leaveAtTop, SheetHead, Words } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { useCast } from '@/lib/client/classic/cast';
import type { CharacterScript } from '@/types/game';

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

export function Chapter({ id, character }: { id: ChapterId; character: CharacterScript }) {
  return <Page key={id} character={character}>{CONTENT[id](character)}</Page>;
}

/** All of it in one go: once the game is over there is nothing to hide. */
export function WholeScript({ character }: { character: CharacterScript }) {
  return <Page character={character}>{CHAPTERS.map(({ id }) => <Fragment key={id}>{CONTENT[id](character)}</Fragment>)}</Page>;
}

function Page({ character, children }: { character: CharacterScript; children: ReactNode }) {
  return (
    <article ref={leaveAtTop} className="classic-chapter">
      <SheetHead title={character.name} note={`${character.occupation}，${character.age} 岁`} className="mb-0" />
      {children}
    </article>
  );
}

const CONTENT: Record<ChapterId, (character: CharacterScript) => ReactNode> = {
  life: ({ isKiller, publicInfo, privateScript, personality, speakingStyle }) => (
    <>
      <Lot isCulprit={isKiller} />
      <Part title="只有你知道的">{privateScript}</Part>
      <Part title="大家都知道的">{publicInfo}</Part>
      <Part title="你这个人">{personality}</Part>
      <Part title="说话的样子">{speakingStyle}</Part>
    </>
  ),
  night: ({ alibi, testimony: { introduction = '', knowledge, open, later, claimed, admitted } }) => (
    <>
      <Part title="开场可以这么说，也可以换成自己的话">{introduction}</Part>
      <Part title="案发时你在哪，对外这么说">{alibi.claimed}</Part>
      <Part title="实际上">{alibi.truth}</Part>
      <List title="你知道的事" items={knowledge.map(text => ({ text }))} />
      <List title="别人问起，可以照实说" items={open.map(text => ({ text }))} />
      <List title="等东西上了桌，再说这几句" items={later.map(({ text, clues }) => ({ text, note: clues.length ? `等的是${clues.map(name => `「${name}」`).join('、')}` : undefined }))} />
      <List title="对外的说法，并不完全属实" items={claimed.map(({ texts, retreat }) => ({ text: texts.join('\n'), retreat }))} />
      <List title="谎话被当面拆穿之后，你才会说" items={admitted.map(text => ({ text }))} />
    </>
  ),
  aims: ({ goals, objectives, secrets }) => (
    <>
      {goals.length > 0
        ? <List title="你要做到，揭晓时按这几件算分" items={goals.map(({ text, points }) => ({ text, note: `${points} 分` }))} />
        : <List title="你要做到" items={objectives.map(({ description, type, isSecret }) => ({ text: description, note: [type === 'primary' && '最要紧', isSecret && '别说出去'].filter(Boolean).join('，') }))} />}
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

interface Item {
  text: string;
  note?: string;
  /** What to say instead, once it has been disproved. */
  retreat?: string;
}

function List({ title, items }: { title: string; items: Item[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="printed"><Phrases text={title} /></h2>
      <ol className="classic-chapter-list">
        {items.map(({ text, note, retreat }, i) => (
          <li key={i}>
            <Prose text={text} />
            {note && <small>{note}</small>}
            {retreat && <Prose className="classic-chapter-retreat" lead={<span className="printed">要是被戳穿，就改口说 </span>} text={retreat} />}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Others({ character }: { character: CharacterScript }) {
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
