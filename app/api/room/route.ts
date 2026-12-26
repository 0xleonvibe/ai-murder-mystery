import { openCaseRoom } from '@/lib/cases/room-case';
import { seatReply } from '@/lib/room/access';
import { Refusal, route } from '@/lib/room/errors';
import { RateLimit, clientIp } from '@/lib/room/rate-limit';
import { newRoom, parseBody, readText } from '@/lib/room/requests';
import { importScenario } from '@/lib/scenarios/import';
import { getScenarioById } from '@/lib/scenarios/registry';
import { createRoom } from '@/lib/store/rooms';

/** Far more than any other request may have: this one can bring a whole scenario along. */
const BODY_LIMIT_KB = 256;

// Rooms are kept for weeks. Without a proxy everybody at home shares one address, hence so many.
const newRooms = new RateLimit(60, 10 * 60_000);

export const POST = route('Create room', async req => {
  const text = await readText(req, BODY_LIMIT_KB * 1024);
  if (text === undefined) throw new Refusal('too_large', `剧本文件太大了，最多 ${BODY_LIMIT_KB} KB。`);
  if (!newRooms.allow(clientIp(req))) throw new Refusal('rate_limited', '开的房间太多了，过几分钟再试。');

  const wanted = parseBody(text, newRoom);
  if (wanted.mode === 'detective') {
    const opened = openCaseRoom(wanted.caseId, wanted.hostName);
    return seatReply(req, opened, opened.hostPlayerId);
  }

  const { caseId, hostName, flowId, autoAdvance } = wanted;
  // `null` is a scenario too, a broken one: somebody has chosen a file and does not mean to play the case.
  const customScenario = wanted.customScenario === undefined ? undefined : importScenario(wanted.customScenario);
  const scenario = customScenario ?? getScenarioById(caseId);
  if (!scenario) throw new Refusal('not_available', '没有这个案件。');
  const room = createRoom({ scenarioId: scenario.id, hostName, flowId, autoAdvance, customScenario });
  return seatReply(req, room, room.hostPlayerId);
});
