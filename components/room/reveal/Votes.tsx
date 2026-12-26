'use client';

import { Tied } from '@/components/kit';
import { useCast } from '@/lib/client/classic/cast';
import type { RevealInfo } from '@/types/game';

import { Face } from '../cast/Face';

/** 票数: a pile of ballots for everybody who was named, with the names of those who wrote them and what made them. */
export function Votes({ reveal }: { reveal: RevealInfo }) {
  const people = useCast();
  const personOf = (id: string) => people.find(person => person.id === id);
  const playerOf = (id: string) => reveal.cast.find(({ characterId }) => characterId === id)?.playerName ?? '补位';
  const piles = reveal.tally.filter(({ votes }) => votes > 0).sort((a, b) => b.votes - a.votes);
  if (!piles.length) return <p className="classic-file-empty">这一局没有人投票。</p>;
  return (
    <ul className="classic-piles">
      {piles.map(({ characterId, votes }) => {
        const accused = personOf(characterId);
        return accused && (
          <li key={characterId}>
            <header>
              <Face person={accused} />
              <h2><b className="woodtype text-head">{accused.name}</b>{characterId === reveal.killerCharacterId && <small>凶手</small>}</h2>
              <span className="classic-digits woodtype">{votes}</span><span className="printed">票</span>
            </header>
            <ul>
              {reveal.ballots.filter(ballot => ballot.accusedCharacterId === characterId).map(({ voterCharacterId, reason }) => {
                const voter = personOf(voterCharacterId);
                return voter && (
                  <li key={voterCharacterId}>
                    <Face person={voter} />
                    <div>
                      <span>{voter.name}</span><small>{playerOf(voterCharacterId)}</small>
                      {reason && <p><Tied text={reason} /></p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
