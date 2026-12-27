import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { CaseRoom } from '@/components/case';
import { RoomClient } from '@/components/room/RoomClient';
import { RoomProblemPage } from '@/components/shared/RoomProblem';
import { toCaseCard } from '@/lib/case-engine';
import { getCase } from '@/lib/cases/registry';
import { roomMode } from '@/lib/room/access';
import { homeOrigins } from '@/lib/room/home-network.mjs';
import { RateLimit, clientIp } from '@/lib/room/rate-limit';
import { getRoomByCode } from '@/lib/store/rooms';

import { Typeface } from '../../Typeface';

export const dynamic = 'force-dynamic';

/** Like /api/room/resolve: room codes are short enough to be guessed by somebody who may try often. */
const lookups = new RateLimit(60, 60_000);

/**
 * For the invitation (components/shared/invite.ts) on the computer the game runs on, which has it open as localhost.
 * Looked up every time, because a laptop changes its network. scripts/play.mjs gives the port: started in another way, for
 * example in a container, the server cannot tell how others reach it.
 */
async function HomeOrigin() {
  const port = process.env.MM_HOME_PORT;
  const [origin] = port ? await homeOrigins(port) : [];
  return origin && <meta name="home-origin" content={origin} />;
}

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!lookups.allow(clientIp({ headers: await headers() }))) return <RoomProblemPage kind="busy" />;
  const room = getRoomByCode(code);
  if (!room) notFound();
  if (roomMode(room) === 'classic') return <><HomeOrigin /><RoomClient code={room.code} /><Typeface of={room.scenarioId} /></>;

  const bundle = getCase(room.scenarioId);
  if (!bundle) notFound();
  // What everybody may see on the home page anyway. The view of the player comes later, for those who have a seat.
  return <><HomeOrigin /><CaseRoom roomId={room.id} code={room.code} card={toCaseCard(bundle.file, bundle.assets)} /><Typeface of={room.scenarioId} /></>;
}
