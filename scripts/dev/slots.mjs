// Every instance that scripts/dev/serve.mjs starts has a slot, and the slot has a port: w7 is http://localhost:4107.

/** w1 to w20. */
export const isSlot = name => /^w([1-9]|1\d|20)$/.test(name ?? '');
export const portOf = slot => 4100 + Number(slot.slice(1));
export const addressOf = slot => `http://localhost:${portOf(slot)}`;
