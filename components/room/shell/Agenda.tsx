'use client';

import { Icon, Words } from '@/components/kit';
import { playedBy, useCast } from '@/lib/client/classic/cast';
import { useRoom } from '@/lib/client/classic/store';
import { PHASE_NARRATIONS } from '@/lib/game-engine/phase-manager';
import { phaseName } from '@/lib/phases';
import type { GamePhase } from '@/types/game';

import { Face } from '../cast/Face';
import { NextPhaseButton, useNextPhase } from './NextPhase';
import { useWait } from './use-wait';

/** 这一局: what comes when, and who is here. The host leads on from here. */
export function Agenda() {
  const { room, scenario } = useRoom();
  const people = useCast();
  const isHost = useNextPhase() !== undefined;
  const wait = useWait('带大家往下走。');
  const phases: GamePhase[] = room.phaseSequence.filter(phase => phase !== 'LOBBY');
  const now = phases.indexOf(room.currentPhase);
  return (
    <div className="classic-agenda">
      <section>
        <p className="text-body font-semibold">{PHASE_NARRATIONS[room.currentPhase]}</p>
        <div className="my-3">{isHost ? <NextPhaseButton /> : <p className="text-body text-ink-soft">{wait}</p>}</div>
        <ol className="classic-agenda-phases">
          {phases.map((phase, i) => (
            <li key={phase} aria-current={i === now ? 'step' : undefined} data-over={i < now || undefined}>
              <span>{phaseName(phase, room.phaseSequence)}</span>
              {i < now ? <Icon name="check" className="ml-auto" /> : scenario.phaseDurations?.[phase] && <span className="classic-agenda-minutes">约 {scenario.phaseDurations[phase]} 分钟</span>}
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3 className="printed">在座的人</h3>
        <ul>
          {people.map(person => (
            <li key={person.id} className="classic-agenda-person">
              <Face person={person} />
              <span className="classic-agenda-character"><b>{person.name}</b><span><Words text={person.title} /></span></span>
              <span className="classic-agenda-player">{playedBy(person)}{person.player?.isHost && '，主持'}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-small text-ink-soft">房间码 {room.code}</p>
      </section>
    </div>
  );
}
