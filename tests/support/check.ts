// Minimal assertions in the style of the other test files.

import type { Refusal } from '../../lib/room/errors.ts';

let pass = 0;
let fail = 0;

export function check(name: string, ok: boolean, detail = ''): void {
  if (ok) { pass += 1; console.log('  ✓', name); } else { fail += 1; console.log('  ✗ FAIL:', name, detail); }
}

/** The code and the words with which the server turns something away, '' when it goes through. */
export function refusalOf(attempt: () => unknown): string {
  try {
    attempt();
    return '';
  } catch (cause) {
    const { problem } = cause as Partial<Refusal>;
    return problem ? `${problem.code} ${problem.error}` : `crash ${cause}`;
  }
}

/** Prints the totals and sets the exit code. Call it last. */
export function finish(): void {
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail || !pass) process.exitCode = 1;
}
