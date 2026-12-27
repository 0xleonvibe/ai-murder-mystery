import { castVote } from '@/lib/game-engine/votes';
import { takeClassicRequest } from '@/lib/room/access';
import { roomNotFound, route } from '@/lib/room/errors';
import { tellVotes } from '@/lib/room/news';
import { voteRequest } from '@/lib/room/requests';
import { changeRoom } from '@/lib/store/rooms';

/** Everybody has one vote, and may change it until the votes are counted. */
export const POST = route('Vote', async (req, { id }: { id: string }) => {
  const { player, scenario, body: { accusedCharacterId } } = await takeClassicRequest(req, id, voteRequest);
  const change = changeRoom(id, room => ({ next: castVote(room, scenario, player, accusedCharacterId) }));
  if (!change) throw roomNotFound();
  tellVotes(change.room);
  return Response.json({ ok: true, voteCount: Object.keys(change.room.votes).length, youVotedFor: accusedCharacterId });
});
