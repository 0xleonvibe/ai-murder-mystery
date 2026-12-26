'use client';

import { useState } from 'react';

import { Option, ScrollFade } from '@/components/kit';
import { usePlaying } from '@/lib/client/moments';
import type { Id, SuspectView, TopicView } from '@/types/case';

import './Topics.css';
import { WhatNext } from './WhatNext';

const rank = ({ done, isNew }: TopicView): number => (isNew ? 0 : done ? 2 : 1);

const arrange = (topics: TopicView[]) => ({
  order: [...topics].sort((a, b) => rank(a) - rank(b)).map(({ id }) => id),
  spent: topics.every(({ done }) => done),
});

/** 话题: a stack of questions. New ones lie on top, those that have been asked at the bottom. */
export function Topics({ person, onAsk }: { person: SuspectView; onAsk: (topicId: Id) => void }) {
  const { topics } = person;
  const playing = usePlaying();
  // As it was when the list was opened: whatever the others ask in the meantime, nothing moves away under a finger.
  // It comes back before the outcome of the last question has been played, though, and that may bring new ones.
  const [stack, setStack] = useState({ ...arrange(topics), early: playing });
  if (stack.early && !playing) setStack({ ...arrange(topics), early: false });

  const listed = stack.order.flatMap(id => topics.filter(topic => topic.id === id));
  const added = topics.filter(({ id }) => !stack.order.includes(id));
  return (
    <ScrollFade className="talk-list">
      <ul className="talk-topics">
        {stack.spent && <li><WhatNext person={person} /></li>}
        {[...listed, ...added].map(({ id, label, done, isNew }) => (
          <li key={id}><Option label={label} used={done} fresh={isNew} onPress={() => onAsk(id)} /></li>
        ))}
      </ul>
    </ScrollFade>
  );
}
