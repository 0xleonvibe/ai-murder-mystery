// What only this server can work out. The seats of the players are signed with it, and the options they choose from get
// their names from it.

import { createHmac, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { SECRET_FILE } from '../store/files.ts';

let secret: string | undefined;

/** Made up once by this server and kept next to the rooms. */
function storedSecret(): string {
  mkdirSync(dirname(SECRET_FILE), { recursive: true });
  try {
    writeFileSync(SECRET_FILE, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  } catch {
    // There is one already.
  }
  return readFileSync(SECRET_FILE, 'utf8');
}

/** HMAC-SHA256. A new use has to begin its texts with a word of its own, so that no two uses ever sign the same one. */
export function signatureOf(text: string, encoding: 'base64url' | 'hex'): string {
  secret ??= process.env.ROOM_AUTH_SECRET || storedSecret();
  return createHmac('sha256', secret).update(text).digest(encoding);
}
