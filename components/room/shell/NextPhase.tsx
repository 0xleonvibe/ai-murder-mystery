'use client';

import { InkButton, Stub } from '@/components/kit';
import { useCast } from '@/lib/client/classic/cast';
import { useSections } from '@/lib/client/classic/nav';
import { advance, useBusy, useRoom } from '@/lib/client/classic/store';
import { getNextPhase } from '@/lib/game-engine/phase-manager';
import { PHASES } from '@/lib/phases';

const NOTHING_TO_COUNT = '至少要有一票才能揭晓';

/** What the host leads everybody into. undefined: this player is not the host, or there is nothing left to come. */
export function useNextPhase() {
  const { room, you } = useRoom();
  const next = getNextPhase(room.currentPhase, room.phaseSequence);
  return next && you.publicId === room.hostPublicId ? next : undefined;
}

/** For the lower edge of a page: a tap leads to where the step is taken, since it takes everybody along. */
export function NextPhaseStub() {
  const next = useNextPhase();
  const { openLayer } = useSections();
  return next && <Stub label={PHASES[next].enter} onPress={() => openLayer('agenda')} />;
}

/** The step itself. It does not wait for votes that are missing, but says so. */
export function NextPhaseButton({ className }: { className?: string }) {
  const { room } = useRoom();
  const people = useCast();
  const next = useNextPhase();
  const busy = useBusy('advance');
  if (!next) return null;
  const from = room.currentPhase;
  const missing = from === 'VOTING' && !room.allHumansVoted ? room.connectedHumanCount - room.humansVotedCount : 0;
  // Stand-ins vote when the votes are counted, at the latest. Without them there may be nothing to count.
  const nothingToCount = from === 'VOTING' && room.voteCount === 0 && !people.some(({ isStandIn }) => isStandIn);
  return (
    <InkButton
      hold
      className={className}
      label={busy ? '正在往下走' : PHASES[next].enter}
      note={nothingToCount ? NOTHING_TO_COUNT : missing > 0 ? `还有 ${missing} 个人没投，按住就不等了` : '按住，一起往下走'}
      disabledReason={nothingToCount ? NOTHING_TO_COUNT : undefined}
      onPress={() => void advance(from, missing > 0)}
    />
  );
}
