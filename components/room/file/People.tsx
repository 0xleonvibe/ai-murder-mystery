'use client';

import { bringIntoView, TextButton, Tied, Words } from '@/components/kit';
import { playedBy, useCast, type Person } from '@/lib/client/classic/cast';
import { useSections } from '@/lib/client/classic/nav';
import { useRoom } from '@/lib/client/classic/store';

import { Face } from '../cast/Face';
import { Prose } from '../shell/Prose';

/** 人物: what everybody knows about everybody. */
export function People() {
  const people = useCast();
  const { focus } = useSections();
  const nameOf = (id: string) => people.find(person => person.id === id)?.name ?? '';
  return (
    <ul className="classic-people">
      {people.map(person => <Entry key={person.id} person={person} nameOf={nameOf} isWanted={person.id === focus} />)}
    </ul>
  );
}

function Entry({ person, nameOf, isWanted }: { person: Person; nameOf: (id: string) => string; isWanted: boolean }) {
  const { openPerson, openScript, go } = useSections();
  const isOver = useRoom().reveal !== undefined;
  return (
    <li ref={isWanted ? bringUp : undefined} className="classic-person" data-wanted={isWanted || undefined}>
      <Face person={person} />
      <div>
        <h2><b className="woodtype text-head">{person.name}</b><small><Words text={person.title} />，{person.age} 岁</small></h2>
        <p className="printed">{playedBy(person)}</p>
        <Prose text={person.intro} />
        {person.relations.length > 0 && (
          <dl className="classic-relations">
            {person.relations.map(({ personId, text }) => <div key={personId}><dt>和{nameOf(personId)}</dt><dd><Tied text={text} /></dd></div>)}
          </dl>
        )}
        {isOver
          ? <TextButton label="看剧本" onPress={() => openScript(person.id)} />
          : <TextButton label={person.isYou ? '翻开自己的剧本' : '私下谈谈'} onPress={() => (person.isYou ? go('script') : openPerson(person.id))} />}
      </div>
    </li>
  );
}

const bringUp = (entry: HTMLLIElement | null) => bringIntoView(entry, 'instant', 'start');
