import { castMissingVotes, runNpcVoting } from '@/lib/agents/npc-voter';
import { openPhase } from '@/lib/agents/room-group-chat';
import { moveOn } from '@/lib/game-engine/room-engine';
import { publish } from '@/lib/realtime/room-bus';
import { takeClassicRequest } from '@/lib/room/access';
import { inBackground, roomNotFound, route } from '@/lib/room/errors';
import { tellLines } from '@/lib/room/news';
import { advanceRequest } from '@/lib/room/requests';
import { projectRoomForPlayer } from '@/lib/scenarios/projection';
import { changeRoom } from '@/lib/store/rooms';

export const POST = route('Advance room', async (req, { id }: { id: string }) => {
  const { player, scenario, body } = await takeClassicRequest(req, id, advanceRequest);
  const change = changeRoom(id, stored => {
    // Nobody waits for an NPC: whoever has not voted yet does so now, before anything is decided.
    const current = stored.currentPhase === 'VOTING' ? castMissingVotes(stored, scenario) : stored;
    return { next: moveOn(current, scenario, player.id, body, Date.now()) };
  });
  if (!change) throw roomNotFound();

  const { before, room } = change;
  if (room.currentPhase !== before.currentPhase) publish(id, { type: 'phase_change', phase: room.currentPhase, round: room.round });
  tellLines(change);
  publish(id, { type: 'room_state' });
  if (room.currentPhase === 'REVEAL') publish(id, { type: 'reveal' });
  // They may take their time over it: nothing here waits for them.
  if (room.currentPhase === 'VOTING') inBackground('NPC voting', runNpcVoting(id, scenario));
  inBackground('The opening of a phase', openPhase(id));
  return Response.json(projectRoomForPlayer(room, scenario, player.id));
});
