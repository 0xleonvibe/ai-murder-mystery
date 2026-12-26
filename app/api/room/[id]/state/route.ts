import { viewCaseRoom } from '@/lib/cases/room-case';
import { roomMode, scenarioOf, takeSeat } from '@/lib/room/access';
import { withAuthCookie } from '@/lib/room/auth';
import { roomNotFound, route } from '@/lib/room/errors';
import { projectRoomForPlayer } from '@/lib/scenarios/projection';

/** The room as the player may see it. Who that is, the cookie alone decides. */
export const GET = route('Room state', (req, { id }: { id: string }) => {
  const { room, player } = takeSeat(req, id);
  const view = roomMode(room) === 'detective' ? viewCaseRoom(id, player.id) : projectRoomForPlayer(room, scenarioOf(room), player.id);
  if (!view) throw roomNotFound();
  // Coming back is what keeps a seat: the cookie starts over with every visit.
  return withAuthCookie(req, Response.json(view, { headers: { 'Cache-Control': 'private, no-store' } }), id, player.id);
});
