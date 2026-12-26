'use client';

import { Icon } from '@/components/kit';
import { useCast } from '@/lib/client/classic/cast';
import type { ObjectiveScore, RevealInfo } from '@/types/game';

import { Face } from '../cast/Face';

const WORDS: Record<ObjectiveScore['kind'], string> = {
  escape: '没被大家认出来',
  not_accused: '没被错当成凶手',
  secret_hidden: '一票也没沾上',
  vote_correct: '投对了凶手',
};

/** 得分: who has made the most of the evening. */
export function Scores({ reveal }: { reveal: RevealInfo }) {
  const people = useCast();
  const cards = [...reveal.scoreboard].sort((a, b) => b.total - a.total);
  return (
    <ol className="classic-scores">
      {cards.map(card => {
        const person = people.find(({ id }) => id === card.characterId);
        return person && (
          <li key={card.characterId} data-you={person.isYou || undefined}>
            <Face person={person} />
            <div>
              <h2><b className="woodtype text-head">{person.name}</b><small>{[person.isYou ? '你' : card.playerName ?? '补位', card.isKiller && '凶手'].filter(Boolean).join('，')}</small></h2>
              <ul>
                {card.objectives.map(({ kind, achieved, points }) => (
                  <li key={kind} data-missed={!achieved || undefined}><Icon name={achieved ? 'check' : 'close'} className="classic-scores-mark" /><span>{WORDS[kind]}</span>{achieved && <b>+{points}</b>}</li>
                ))}
              </ul>
            </div>
            <span className="classic-digits woodtype">{card.total}<span className="sr-only"> 分</span></span>
          </li>
        );
      })}
    </ol>
  );
}
