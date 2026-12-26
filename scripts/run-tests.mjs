// Runs every tests/*.test.ts in its own process, several at a time. `npm test [name…]` runs matching files only.
// Output of a passing file is reduced to its last line; a failing file is printed in full.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = path.resolve(import.meta.dirname, '../tests');
const wanted = process.argv.slice(2);
const files = fs.readdirSync(dir).filter(name => name.endsWith('.test.ts') && (!wanted.length || wanted.some(part => name.includes(part)))).sort();
const queue = [...files];
let failed = 0;

function run(name) {
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(dir, name)], { cwd: path.dirname(dir) });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.on('close', code => {
      const text = output.trim();
      if (code) failed += 1;
      console.log(`${code ? '✗' : '✓'} ${name} (${((Date.now() - started) / 1000).toFixed(1)}s) ${code ? `\n${text}` : text.slice(text.lastIndexOf('\n') + 1)}`);
      resolve();
    });
  });
}

await Promise.all(Array.from({ length: Math.min(6, os.cpus().length) }, async () => {
  for (let name = queue.shift(); name; name = queue.shift()) await run(name);
}));
console.log(`${files.length - failed}/${files.length} test files passed`);
if (failed || !files.length) process.exitCode = 1;
