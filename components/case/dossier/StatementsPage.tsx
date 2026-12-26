'use client';

import { useEffect, useRef } from 'react';

import { useNav } from '@/lib/client/nav';
import type { Id } from '@/types/case';

import { useView } from '../useView';
import { Blank } from './Blank';
import { centre } from './centre';
import { IdPhoto } from './IdPhoto';
import { PageHead } from './PageHead';
import { StatementLine } from './StatementLine';
import './StatementsPage.css';

/** 证词: what can be held against somebody, under the name of whoever said it. */
export function StatementsPage({ focus, unseen }: { focus?: Id; unseen: readonly Id[] }) {
  const { statements, suspects, assets } = useView();
  const { go } = useNav();
  const sought = useRef<HTMLLIElement>(null);
  useEffect(() => centre(sought.current), [focus]);

  const speakers = suspects.filter(({ id }) => statements.some(({ characterId }) => characterId === id));
  const broken = statements.filter(statement => statement.broken).length;
  return (
    <section>
      <PageHead title="证词" note={statements.length ? `${statements.length} 句${broken ? `，拆穿了 ${broken} 句` : ''}` : undefined} />
      {statements.length === 0 && (
        <Blank title="还没有证词" text="去「问话」找人聊。话里能拿来核对的句子，会自动记到这一页，写明是谁说的、说的是几点。" action={{ label: '去问话', onPress: () => go('talk') }} />
      )}
      {speakers.map(({ id, name, title }, i) => (
        <article key={id} className="statements-by">
          <IdPhoto sprites={assets?.sprites[id]} tilt={i % 2 ? 1.6 : -2} />
          <header>
            <h3 className="woodtype">{name}</h3>
            <p>{title}</p>
          </header>
          <ul>
            {statements.filter(({ characterId }) => characterId === id).map(statement => (
              <StatementLine
                key={statement.id}
                ref={statement.id === focus ? sought : undefined}
                statement={statement}
                fresh={unseen.includes(statement.id)}
                sought={statement.id === focus}
              />
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
