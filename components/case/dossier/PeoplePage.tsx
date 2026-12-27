'use client';

import { Fragment, type CSSProperties, type ReactNode } from 'react';

import { feedback, Pin, Portrait, ScrollFade, Tied, Words } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import type { Id, SuspectView } from '@/types/case';

import { useView } from '../useView';
import './PeoplePage.css';
import { StatementLines } from './StatementLines';

/** 人物: everybody's photograph, and the file of the one that is picked. Without a `person` it is the victim's. */
export function PeoplePage({ person }: { person?: SuspectView }) {
  const { suspects, assets, case: { victim } } = useView();
  const { go } = useNav();
  const everybody = [...suspects, victim], current = (person ?? victim).id;
  const pictureOf = (id: Id) => (id === victim.id ? { painting: assets?.victim } : { sprites: assets?.sprites[id] });
  const pick = (id: Id) => {
    if (id === current) return;
    feedback('page');
    go('file', { tab: 'people', id });
  };
  return (
    <div className="people-page dossier-columns">
      <nav aria-label="选一个人" className="people-roster" style={{ '--pairs': Math.ceil(everybody.length / 2) } as CSSProperties}>
        {everybody.map(({ id, name }, i) => (
          <button key={id} type="button" aria-current={id === current || undefined} className="people-face" onClick={() => pick(id)}>
            <Portrait {...pictureOf(id)} tilt={TILTS[i % TILTS.length]} dim={id !== current} className="people-face-photo" />
            {name}
          </button>
        ))}
      </nav>
      <Fragment key={current}>
        <div className="people-photo"><Portrait {...pictureOf(current)} tilt={-1.4} /><Pin className="people-photo-pin" /></div>
        <ScrollFade className="people-record dossier-column">{person ? <SuspectRecord person={person} /> : <VictimRecord />}</ScrollFade>
      </Fragment>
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
      <p className="people-intro"><Tied text={person.intro} /></p>
      <section>
        <h3 className="printed">说过的话</h3>
        {said.length > 0 && <StatementLines statements={said} />}
        {said.length === 0 && <p className="people-silent">{person.met ? '还没说出能拿来核对的话。换个话题再问问。' : '还没见过面。'}</p>}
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
      <p className="people-intro"><Tied text={victim.intro} /></p>
      <section>
        <h3 className="printed">案发时知道的</h3>
        <dl className="people-facts">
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
    <header className="people-head">
      <h2 className="woodtype text-title"><Words text={name} /></h2>
      <p className="people-role"><Words text={role} /></p>
      <p>{children}</p>
    </header>
  );
}
