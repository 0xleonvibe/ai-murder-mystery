// Minimal assertions in the style of the other test files.

let pass = 0;
let fail = 0;

export function check(name: string, ok: boolean, detail = ''): void {
  if (ok) { pass += 1; console.log('  ✓', name); } else { fail += 1; console.log('  ✗ FAIL:', name, detail); }
}

/** Prints the totals and sets the exit code. Call it last. */
export function finish(): void {
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail || !pass) process.exitCode = 1;
}
