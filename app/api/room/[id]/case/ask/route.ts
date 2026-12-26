import { askCase } from '@/lib/cases/room-case';
import { streamReply } from '@/lib/realtime/sse';
import { takeSeat } from '@/lib/room/access';
import { route } from '@/lib/room/errors';
import { askRequest, readBody } from '@/lib/room/requests';

/** An SSE stream of AskEvents. Refusals that are known before the answer starts are plain JSON replies. */
export const POST = route('Free question', async (req, { id }: { id: string }) => {
  const { player } = takeSeat(req, id, 'detective');
  return streamReply(askCase(id, player.id, await readBody(req, askRequest)));
});
