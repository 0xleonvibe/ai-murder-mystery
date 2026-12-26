import { answerRemark } from '@/lib/agents/room-group-chat';
import { presentClue } from '@/lib/game-engine/room-investigation';
import { publish } from '@/lib/realtime/room-bus';
import { takeClassicRequest } from '@/lib/room/access';
import { inBackground, roomNotFound, route } from '@/lib/room/errors';
import { tellLines } from '@/lib/room/news';
import { presentRequest } from '@/lib/room/requests';
import { projectRoomForPlayer } from '@/lib/scenarios/projection';
import { changeRoom } from '@/lib/store/rooms';

/** Shows everybody a clue out of one's own notebook. */
export const POST = route('Present clue', async (req, { id }: { id: string }) => {
  const { player, scenario, body: { clueId } } = await takeClassicRequest(req, id, presentRequest);
  const change = changeRoom(id, current => ({ next: presentClue(current, scenario, player.id, clueId) }));
  if (!change) throw roomNotFound();
  const { before, room } = change;
  tellLines(change);
  publish(id, { type: 'room_state' });
  const isNew = room.publicClues.length > before.publicClues.length;
  if (isNew) inBackground('An answer to a clue', answerRemark(id, { phase: room.currentPhase, words: '', characterId: player.assignedCharacterId, clueId }));
  return Response.json({ view: projectRoomForPlayer(room, scenario, player.id) });
});
