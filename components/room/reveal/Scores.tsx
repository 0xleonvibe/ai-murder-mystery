'use client';

import { Icon, Tied } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { useCast } from '@/lib/client/classic/cast';
import type { RevealInfo } from '@/types/game';

import { Face } from '../cast/Face';

/** 得分: who has won, and what everybody has made of the evening besides. */
export function Scores({ reveal }: { reveal: RevealInfo }) {
  const people = useCast();
  const cards = [...reveal.scoreboard].sort((a, b) => b.total - a.total);
  return (
    <>
      <p className="classic-scores-side">
        <b><Phrases text={reveal.groupCorrect ? '凶手被认出来了，其他人赢。' : '凶手脱身了，赢的是凶手。'} /></b>
        <Phrases text="分数是另一回事：各人有各人要做到的事，做到一件算一件。" />
      </p>
      <ol className="classic-scores">
        {cards.map(card => {
          const person = people.find(({ id }) => id === card.characterId);
          return person && (
            <li key={card.characterId} data-you={person.isYou || undefined}>
              <Face person={person} />
              <div>
                <h2><b className="woodtype text-head">{person.name}</b><small>{[person.isYou ? '你' : card.playerName ?? '补位', card.isKiller && '凶手'].filter(Boolean).join('，')}</small></h2>
                <ul>
                  {card.objectives.map(({ text, achieved, points }, i) => (
                    <li key={i} data-missed={!achieved || undefined}><Icon name={achieved ? 'check' : 'close'} className="classic-scores-mark" /><Tied text={text} />{achieved && <b>+{points}</b>}</li>
                  ))}
                </ul>
              </div>
              <span className="classic-digits woodtype">{card.total}<span className="sr-only"> 分</span></span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
