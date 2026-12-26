import { askInPrivate } from '@/lib/agents/private-talk';
import { writeInPrivate } from '@/lib/game-engine/table-talk';
import { publish } from '@/lib/realtime/room-bus';
import { takeClassicRequest } from '@/lib/room/access';
import { Refusal, route } from '@/lib/room/errors';
import { privateChatRequest } from '@/lib/room/requests';
import { updateRoom } from '@/lib/store/rooms';
import type { ChatMessage } from '@/types/game';

/** Another player reads it whenever they like. An NPC answers, and so does this request, once that is done. */
export const POST = route('Private chat', async (req, { id }: { id: string }) => {
  const { room, player, scenario, body } = await takeClassicRequest(req, id, privateChatRequest);
  const { targetCharacterId, message: words } = body;
  if (!words) throw new Refusal('bad_request', '还没写要说什么。');
  if (targetCharacterId === player.assignedCharacterId) throw new Refusal('bad_request', '不能和自己私谈。');
  if (!scenario.characters.some(person => person.id === targetCharacterId)) throw new Refusal('not_available', '没有这个人。');

  const line: ChatMessage = { id: body.id, role: 'player', characterId: targetCharacterId, playerId: player.id, content: words, timestamp: Date.now() };
  if (room.characterControl[targetCharacterId]?.kind === 'npc') {
    await askInPrivate(id, scenario, player, targetCharacterId, line);
  } else {
    updateRoom(id, current => writeInPrivate(current, line));
    // Everybody hears this, so it does not say who has been written to.
    publish(id, { type: 'room_state' });
  }
  return Response.json({ ok: true });
});
