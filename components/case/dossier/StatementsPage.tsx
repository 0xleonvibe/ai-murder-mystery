'use client';

import { Portrait, SheetHead } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import type { Id } from '@/types/case';

import { useView } from '../useView';
import { Blank } from './Blank';
import { StatementLines } from './StatementLines';
import './StatementsPage.css';

/** 证词: what can be held against somebody, under the name of whoever said it. */
export function StatementsPage({ focus, unseen }: { focus?: Id; unseen: readonly Id[] }) {
  const { statements, suspects, assets } = useView();
  const { go } = useNav();
  const speakers = suspects.map(person => ({ ...person, said: statements.filter(({ characterId }) => characterId === person.id) })).filter(({ said }) => said.length);
  const broken = statements.filter(statement => statement.broken).length;
  return (
    <section>
      <SheetHead title="证词" note={statements.length ? `${statements.length} 句${broken ? `，拆穿了 ${broken} 句` : ''}` : undefined} size="head" level={2} />
      {statements.length === 0 && (
        <Blank title="还没有证词" text="去「问话」找人聊。话里能拿来核对的句子，会自动记到这一页，写明是谁说的、说的是几点。" action={{ label: '去问话', onPress: () => go('talk') }} />
      )}
      {speakers.map(({ id, name, title, said }, i) => (
        <article key={id} className="statements-by">
          <Portrait sprites={assets?.sprites[id]} tilt={i % 2 ? 1.6 : -2} className="statements-by-photo" />
          <header>
            <h3 className="woodtype text-sub">{name}</h3>
            <p>{title}</p>
          </header>
          <StatementLines statements={said} focus={focus} unseen={unseen} />
        </article>
      ))}
    </section>
  );
}
