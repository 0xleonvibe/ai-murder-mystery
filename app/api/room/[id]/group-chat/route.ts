import { answerRemark } from '@/lib/agents/room-group-chat';
import { requirePhase } from '@/lib/game-engine/phase-gate';
import { speakUp } from '@/lib/game-engine/table-talk';
import { takeClassicRequest } from '@/lib/room/access';
import { Refusal, inBackground, roomNotFound, route } from '@/lib/room/errors';
import { tellLines } from '@/lib/room/news';
import { groupChatRequest } from '@/lib/room/requests';
import { changeRoom } from '@/lib/store/rooms';
import type { ChatMessage } from '@/types/game';

/**
 * A player says something to everybody, or (`nudge`) gives the word to those whom nobody plays. Not a matter of whose turn
 * it is: what a player says is heard at once, and whoever has an answer takes their time over it.
 */
export const POST = route('Group chat', async (req, { id }: { id: string }) => {
  const { player, scenario, body } = await takeClassicRequest(req, id, groupChatRequest);
  const isNudge = 'nudge' in body;
  const words = isNudge ? '' : body.message;
  if (!isNudge && !words) throw new Refusal('bad_request', '还没写要说什么。');

  const { id: playerId, assignedCharacterId: characterId } = player;
  const line: ChatMessage | null = isNudge ? null : { id: body.id, role: 'player', characterId, playerId, content: words, timestamp: Date.now() };
  const change = changeRoom(id, room => {
    requirePhase(room, 'allowsChat');
    return { next: line && speakUp(room, scenario, line) };
  });
  if (!change) throw roomNotFound();
  const { before, room } = change;
  tellLines(change);
  const isRepeated = line && room.groupChatHistory.length === before.groupChatHistory.length;
  if (!isRepeated) inBackground('An answer at the table', answerRemark(id, { phase: room.currentPhase, words, characterId }));
  return Response.json({ ok: true });
});
