import { openPhase } from '@/lib/agents/room-group-chat';
import { sseHeaders } from '@/lib/realtime/sse';
import { takeSeat } from '@/lib/room/access';
import { inBackground, route } from '@/lib/room/errors';
import { presenceRequest, readBody } from '@/lib/room/requests';
import { hear, openStream } from '@/lib/room/streams';

export const dynamic = 'force-dynamic';

/**
 * SSE stream of public room events. The client fetches the projected /state again on signal events (room_state /
 * phase_change / reveal / case_changed) and applies group_message / npc_* directly.
 */
export const GET = route('Room events', (req, { id }: { id: string }) => {
  const { player } = takeSeat(req, id);
  const stream = openStream(id, player.id, new URL(req.url).searchParams.get('stream') ?? '', req.signal);
  // While nobody was here, nobody spoke.
  inBackground('The opening of a phase', openPhase(id));
  return new Response(stream, { headers: sseHeaders() });
});

/** The page answers a ping, or says that it is put away. */
export const POST = route('Room presence', async (req, { id }: { id: string }) => {
  const { player } = takeSeat(req, id);
  hear(id, player.id, await readBody(req, presenceRequest));
  return Response.json({ ok: true });
});
