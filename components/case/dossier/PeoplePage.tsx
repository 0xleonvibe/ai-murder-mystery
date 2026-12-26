'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import { feedback, Pin, ScrollFade, Tied, useStage, Words } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import type { Id, SuspectView } from '@/types/case';

import { useView } from '../useView';
import { centre } from './centre';
import { IdPhoto } from './IdPhoto';
import './PeoplePage.css';
import { StatementLine } from './StatementLine';

/** 人物: everybody's photograph, and the file of the one that is picked. Without a `person` it is the victim's. */
export function PeoplePage({ person }: { person?: SuspectView }) {
  const { suspects, assets, case: { victim } } = useView();
  const { go } = useNav();
  const upright = useStage().layout === 'tall';
  const current = (person ?? victim).id;
  const picked = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (upright) centre(picked.current); }, [upright, current]);

  const pictureOf = (id: Id) => (id === victim.id ? { painting: assets?.victim } : { sprites: assets?.sprites[id] });
  const pick = (id: Id) => {
    if (id === current) return;
    feedback('page');
    go('file', { tab: 'people', id });
  };
  const roster = (
    <nav aria-label="选一个人" className="people-roster">
      {[...suspects, victim].map(({ id, name }, i) => (
        <button key={id} ref={id === current ? picked : undefined} type="button" aria-current={id === current || undefined} className="people-roster-face" onClick={() => pick(id)}>
          <IdPhoto {...pictureOf(id)} tilt={TILTS[i % TILTS.length]} />
          <span><span className="people-roster-name">{name}</span></span>
        </button>
      ))}
    </nav>
  );
  return (
    <div className="people-page">
      {upright ? <ScrollFade axis="x">{roster}</ScrollFade> : roster}
      <article key={current} className="people-record">
        <div className="people-record-photo"><IdPhoto {...pictureOf(current)} tilt={-1.4} /><Pin className="people-record-pin" /></div>
        {person ? <SuspectRecord person={person} /> : <VictimRecord />}
      </article>
    </div>
  );
}

const TILTS = [-1.6, 1.2, -0.7, 1.8, -1.1];

function SuspectRecord({ person }: { person: SuspectView }) {
  const said = useView().statements.filter(({ characterId }) => characterId === person.id);
  return (
    <>
      <RecordHead name={person.name} role={person.title}>
        {GENDERS[person.gender]}，{person.age} 岁{person.cracks > 0 && `，拆穿过 ${person.cracks} 句谎话`}
      </RecordHead>
      <p className="people-record-intro"><Tied text={person.intro} /></p>
      <section>
        <h3 className="printed">说过的话</h3>
        {said.length > 0 && <ul>{said.map(statement => <StatementLine key={statement.id} statement={statement} />)}</ul>}
        {said.length === 0 && <p className="people-record-nothing">{person.met ? '还没说出能拿来核对的话。换个话题再问问。' : '还没见过面。'}</p>}
      </section>
    </>
  );
}

const GENDERS: Record<SuspectView['gender'], string> = { female: '女', male: '男' };

function VictimRecord() {
  const { case: { victim, publicFacts } } = useView();
  return (
    <>
      <RecordHead name={victim.name} role={victim.title}>受害人，{victim.age} 岁</RecordHead>
      <p className="people-record-intro"><Tied text={victim.intro} /></p>
      <section>
        <h3 className="printed">案发时知道的</h3>
        <dl className="people-record-facts">
          <div><dt>何事</dt><dd><Tied text={publicFacts.what} /></dd></div>
          <div><dt>何时</dt><dd><Tied text={publicFacts.when} /></dd></div>
          <div><dt>何地</dt><dd><Tied text={publicFacts.where} /></dd></div>
          <div><dt>来由</dt><dd><Tied text={publicFacts.background} /></dd></div>
        </dl>
      </section>
    </>
  );
}

function RecordHead({ name, role, children }: { name: string; role: string; children: ReactNode }) {
  return (
    <header className="people-record-head">
      <h2 className="woodtype">{name}</h2>
      <p className="people-record-role"><Words text={role} /></p>
      <p>{children}</p>
    </header>
  );
}
