import { createHash } from 'node:crypto';

/** A number from 0 up to 1 that looks like chance and is the same every time. */
export const lot = (...about: (string | number)[]): number => parseInt(createHash('sha256').update(about.join(':')).digest('hex').slice(0, 12), 16) / 2 ** 48;
