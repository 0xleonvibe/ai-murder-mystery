import { takeSeat } from '@/lib/room/access';
import { route } from '@/lib/room/errors';
import { kickRequest, readBody } from '@/lib/room/requests';
import { removePlayer } from '@/lib/room/seats';

export const POST = route('Kick player', async (req, { id }: { id: string }) => {
  const { player } = takeSeat(req, id);
  const { publicId } = await readBody(req, kickRequest);
  removePlayer(id, player.id, publicId);
  return Response.json({ ok: true });
});
