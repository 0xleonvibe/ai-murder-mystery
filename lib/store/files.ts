// Where the server keeps what has to outlive it. Both files lie in the same folder, which is a volume in Docker.

import path from 'node:path';

export const DATABASE_FILE = process.env.DATABASE_PATH ?? './data/game.db';
export const SECRET_FILE = path.join(path.dirname(DATABASE_FILE), 'seat-secret');
