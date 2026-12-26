import { investigateRoom } from '@/lib/game-engine/room-investigation';
import { publish } from '@/lib/realtime/room-bus';
import { takeClassicRequest } from '@/lib/room/access';
import { roomNotFound, route } from '@/lib/room/errors';
import { tellLines } from '@/lib/room/news';
import { searchRequest } from '@/lib/room/requests';
import { toClueView } from '@/lib/scenarios/projection';
import { changeRoom } from '@/lib/store/rooms';

export const POST = route('Search', async (req, { id }: { id: string }) => {
  const { player, scenario, body: { locationId } } = await takeClassicRequest(req, id, searchRequest);
  const change = changeRoom(id, current => {
    const { room, result } = investigateRoom(current, scenario, player.id, locationId);
    return { next: room, result };
  });
  if (!change?.result) throw roomNotFound();
  tellLines(change);
  // A search in vain is nobody else's business.
  if (change.room.groupChatHistory.length > change.before.groupChatHistory.length) publish(id, { type: 'room_state' });
  const { newlyFound, ...where } = change.result;
  return Response.json({ result: { ...where, newlyFound: newlyFound.map(toClueView) } });
});
