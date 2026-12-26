// Checks a scenario file in the same way as the server does when a host brings it along, and lists everything at once.
// node scripts/validate-scenario.ts <file.json>        Exit code 1 = no game with it, 2 = no such file or no JSON.

import fs from 'node:fs';

import { parseScenario } from '../lib/scenarios/schema.ts';
import { analyzeSolvability } from '../lib/scenarios/solvability.ts';

const [file] = process.argv.slice(2);
if (!file) {
  console.error('usage: validate-scenario.ts <file.json>');
  process.exit(2);
}

let data: unknown;
try {
  data = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (error) {
  console.error(`读不了这个文件：${(error as Error).message}`);
  process.exit(2);
}

const { scenario, problems } = parseScenario(data);
const issues = scenario ? analyzeSolvability(scenario) : [];
for (const { message } of problems) console.log(`要改：${message}`);
for (const { severity, message } of issues) console.log(`${severity === 'error' ? '要改' : '留意'}：${message}`);
const playable = scenario && !issues.some(({ severity }) => severity === 'error');
console.log(playable ? '可以开局。' : '改好才能开局。');
process.exitCode = playable ? 0 : 1;
