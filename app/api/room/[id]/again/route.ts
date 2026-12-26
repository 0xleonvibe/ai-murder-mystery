import { seatReply, takeSeat } from '@/lib/room/access';
import { playAgain } from '@/lib/room/again';
import { Refusal, route } from '@/lib/room/errors';
import { RateLimit } from '@/lib/room/rate-limit';
import { againRequest, readBody } from '@/lib/room/requests';

const newGames = new RateLimit(10, 60_000);

/** One more game with the same players, in both modes. */
export const POST = route('Play again', async (req, { id }: { id: string }) => {
  const { player } = takeSeat(req, id);
  const { follow } = await readBody(req, againRequest);
  if (!newGames.allow(player.id)) throw new Refusal('rate_limited', '点得太快了，等一会儿再试。');
  const seat = playAgain(id, player.id, follow);
  return seatReply(req, seat.room, seat.playerId);
});
