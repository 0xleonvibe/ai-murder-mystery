'use client';

import { useCast } from '@/lib/client/classic/cast';
import { useRoom } from '@/lib/client/classic/store';

import { Prose } from '../shell/Prose';

/** 时间线: what is known to have happened, in order, tied to one cord. */
export function Timeline() {
  const { timeline } = useRoom().scenario;
  const people = useCast();
  if (!timeline.length) return <p className="classic-file-empty">还没有人说得清事情的先后。</p>;
  return (
    <ol className="classic-events">
      {timeline.map(({ time, event, involvedCharacters }, i) => {
        const names = involvedCharacters.map(id => people.find(person => person.id === id)?.name).filter(Boolean);
        return (
          <li key={i}>
            <time className="woodtype">{time}</time>
            <div>
              <Prose text={event} />
              {names.length > 0 && <p className="printed">{names.join('、')}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
