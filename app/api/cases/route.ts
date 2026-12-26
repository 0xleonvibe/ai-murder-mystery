import { listCaseCards } from '@/lib/cases/room-case';
import { claimedSeats, clearAuthCookie } from '@/lib/room/auth';
import { route } from '@/lib/room/errors';

/** Every seat costs a look at its room. The cookies of the newest rooms come last. */
const SEATS_CHECKED = 50;

/** The catalogue of the home screen, with what this browser has already played. */
export const GET = route('Case list', req => {
  const { cards, gone } = listCaseCards(claimedSeats(req).slice(-SEATS_CHECKED));
  const res = Response.json(cards, { headers: { 'Cache-Control': 'private, no-store' } });
  for (const roomId of gone) clearAuthCookie(req, res, roomId);
  return res;
});
