import { startGame } from '@/lib/game-engine/room-engine';
import { publish } from '@/lib/realtime/room-bus';
import { takeClassicSeat } from '@/lib/room/access';
import { Refusal, roomNotFound, route } from '@/lib/room/errors';
import { reviewAbsent } from '@/lib/room/presence';
import { projectRoomForPlayer } from '@/lib/scenarios/projection';
import { updateRoom } from '@/lib/store/rooms';

export const POST = route('Start room', (req, { id }: { id: string }) => {
  const { player, scenario } = takeClassicSeat(req, id);
  const started = updateRoom(id, room => {
    if (room.hostPlayerId !== player.id) throw new Refusal('host_only', '只有房主可以开局。');
    if (room.status !== 'lobby') throw new Refusal('wrong_stage', '这一局已经开始了。');
    return startGame(room, scenario, Date.now());
  });
  if (!started) throw roomNotFound();
  publish(id, { type: 'phase_change', phase: started.currentPhase, round: started.round });
  publish(id, { type: 'room_state' });
  // Whoever has left the lobby again is not waited for: an NPC plays the character from the beginning.
  return Response.json(projectRoomForPlayer(reviewAbsent(id) ?? started, scenario, player.id));
});
