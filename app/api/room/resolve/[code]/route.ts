import { caseRoomInfo } from '@/lib/cases/room-case';
import { requireStory, roomMode, scenarioOf } from '@/lib/room/access';
import { getAuthedPlayerId } from '@/lib/room/auth';
import { Refusal, roomNotFound, route } from '@/lib/room/errors';
import { RateLimit, clientIp } from '@/lib/room/rate-limit';
import { wasRemoved } from '@/lib/room/seats';
import { toInvitation } from '@/lib/scenarios/projection';
import { getRoomByCode } from '@/lib/store/rooms';

// Anybody may ask, and there are few enough codes to try them all.
const lookups = new RateLimit(30, 60_000);

/** Finds the room behind a code, with what somebody may know before joining. */
export const GET = route('Resolve room', (req, { code }: { code: string }) => {
  if (!lookups.allow(clientIp(req))) throw new Refusal('rate_limited', '查得太快了，过一分钟再试。');
  const room = getRoomByCode(code);
  if (!room) throw roomNotFound();
  requireStory(room);
  const mode = roomMode(room);
  const info = mode === 'detective' ? caseRoomInfo(room) : toInvitation(room, scenarioOf(room));
  const removed = wasRemoved(room, getAuthedPlayerId(req, room.id) ?? '');
  return Response.json({ roomId: room.id, code: room.code, mode, status: room.status, ...info, ...(removed ? { removed } : {}) });
});
