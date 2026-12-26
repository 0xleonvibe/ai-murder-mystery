import { playAction } from '@/lib/cases/room-case';
import { takeSeat } from '@/lib/room/access';
import { route } from '@/lib/room/errors';
import { caseRequest, readBody } from '@/lib/room/requests';

export const POST = route('Case action', async (req, { id }: { id: string }) => {
  const { player } = takeSeat(req, id, 'detective');
  return Response.json(playAction(id, player.id, await readBody(req, caseRequest)));
});
