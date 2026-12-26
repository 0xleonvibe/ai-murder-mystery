import { requireStory, seatReply } from '@/lib/room/access';
import { getAuthedPlayerId } from '@/lib/room/auth';
import { Refusal, roomNotFound, route } from '@/lib/room/errors';
import { RateLimit, clientIp } from '@/lib/room/rate-limit';
import { joinRequest, readBody } from '@/lib/room/requests';
import { sitDown } from '@/lib/room/seats';
import { getRoom } from '@/lib/store/rooms';

/** Keeps a single browser from filling a room with players who are not there. */
const newSeats = new RateLimit(5, 20_000);

export const POST = route('Join room', async (req, { id }: { id: string }) => {
  const room = getRoom(id);
  if (!room) throw roomNotFound();
  requireStory(room);
  const playerId = getAuthedPlayerId(req, id);
  if (playerId && room.players.some(player => player.id === playerId)) return seatReply(req, room, playerId);

  const { name } = await readBody(req, joinRequest);
  if (!newSeats.allow(clientIp(req))) throw new Refusal('rate_limited', '进出得太快了，等半分钟再来。');
  const seat = sitDown(id, name, playerId);
  return seatReply(req, seat.room, seat.player.id);
});
