// Who is asking. A seat belongs to whoever brings its cookie: `<playerId>.<signature of room and player>`. Nothing else in a
// request says who somebody is, and the id is never sent anywhere but in this cookie. Players know each other by `publicId`.

import { randomBytes, timingSafeEqual } from 'node:crypto';

import { signatureOf } from './secret.ts';

/** One cookie per room, so that one browser can hold several seats at the same time. */
const COOKIE_PREFIX = 'mm_auth_';
/** A browser sends all of its seats with every request, and a server refuses more than 16 KB of them. */
const SEATS_KEPT = 30;

const sign = (roomId: string, playerId: string): string => signatureOf(`${roomId}:${playerId}`, 'base64url');

export function signToken(roomId: string, playerId: string): string {
  return `${playerId}.${sign(roomId, playerId)}`;
}

/** The player whom the token gives a seat in this very room, or null. */
export function verifyToken(roomId: string, token: string | null | undefined): string | null {
  if (!token) {
    return null;
  }
  const sep = token.lastIndexOf('.');
  if (sep <= 0 || sep === token.length - 1) {
    return null;
  }
  const playerId = token.slice(0, sep);
  const signature = token.slice(sep + 1);
  const expected = sign(roomId, playerId);

  const provided = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (provided.length !== wanted.length) {
    return null;
  }
  if (!timingSafeEqual(provided, wanted)) {
    return null;
  }
  return playerId;
}

/** The seat cookies of a request by room id, in the order in which the browser first received them. */
function seatTokens(req: Request): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const cookie = part.trim();
    const end = cookie.indexOf('=');
    if (cookie.startsWith(COOKIE_PREFIX) && end > COOKIE_PREFIX.length) {
      tokens.set(cookie.slice(COOKIE_PREFIX.length, end), cookie.slice(end + 1));
    }
  }
  return tokens;
}

/** Whose seat the browser has a valid cookie for. Whether that player is still in the room is another question, see takeSeat. */
export function getAuthedPlayerId(req: Request, roomId: string): string | null {
  return verifyToken(roomId, seatTokens(req).get(roomId));
}

/** Every seat this browser claims to hold, oldest first. `playerId` is null when the signature does not verify. */
export function claimedSeats(req: Request): { roomId: string; playerId: string | null }[] {
  return [...seatTokens(req)].map(([roomId, token]) => ({ roomId, playerId: verifyToken(roomId, token) }));
}

// Long enough to come back to a half-solved case; GET /state renews it.
const COOKIE_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

/**
 * httpOnly (JS can't read the token, limiting XSS token theft), SameSite=Lax (EventSource + navigations still send it).
 * `Secure` follows the protocol the browser used and not NODE_ENV: tablets on the home network open the game over plain
 * http, where they silently drop a Secure cookie and could never sit down.
 */
function setSeatCookie(req: Request, res: Response, roomId: string, token: string, maxAge: number): void {
  const protocol = req.headers.get('x-forwarded-proto')?.split(',')[0].trim() ?? new URL(req.url).protocol;
  const secure = /^https:?$/.test(protocol) ? '; Secure' : '';
  res.headers.append('Set-Cookie', `${COOKIE_PREFIX}${roomId}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

/** The same response, with the cookie of the seat. A browser with too many of them gives up the oldest. */
export function withAuthCookie(req: Request, res: Response, roomId: string, playerId: string): Response {
  setSeatCookie(req, res, roomId, signToken(roomId, playerId), COOKIE_MAX_AGE_SECONDS);
  const others = claimedSeats(req).filter(seat => seat.roomId !== roomId);
  for (const oldest of others.slice(0, 1 - SEATS_KEPT)) {
    clearAuthCookie(req, res, oldest.roomId);
  }
  return res;
}

/** Makes the browser forget a seat that no longer exists. */
export function clearAuthCookie(req: Request, res: Response, roomId: string): void {
  setSeatCookie(req, res, roomId, '', 0);
}

/** What the others in the room know a player by. It opens nothing. */
export function generatePublicId(): string {
  return randomBytes(6).toString('hex');
}
