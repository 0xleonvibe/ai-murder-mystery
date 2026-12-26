// Merges the authored parts of a case, checks them and (with --write) publishes data/cases/<id>.json.
//
//   node scripts/case/build.ts <caseId> [--write] [--warnings] [--json]
//
// Source: content/cases/<caseId>/parts/*.json, each an object with some of the CaseFile's top-level keys. Lists that
// appear in several files (topics per character, for example) are joined in file-name order.
// The output contains ids, codes and numbers only, never authored text. Exit code 1 = errors.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { toScenario } from '../../lib/case-engine/classic-adapter.ts';
import { parseCase } from '../../lib/case-engine/schema.ts';
import type { Issue } from '../../lib/case-engine/schema.ts';
import { solveCase } from '../../lib/case-engine/solver.ts';
import { countCase, validateCase } from '../../lib/case-engine/validate.ts';
import { parseScenario } from '../../lib/scenarios/schema.ts';
import { analyzeSolvability } from '../../lib/scenarios/solvability.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const caseId = args.find(arg => !arg.startsWith('--'));
if (!caseId || !/^[a-z][a-z0-9-]+$/.test(caseId)) {
  console.error('usage: build.ts <caseId> [--write] [--warnings] [--json]');
  process.exit(2);
}

const folder = path.join(ROOT, 'content/cases', caseId, 'parts');
const issues: Issue[] = [];
const merged: Record<string, unknown> = {};
const origin: Record<string, string> = {};
const names = fs.existsSync(folder) ? fs.readdirSync(folder).filter(name => name.endsWith('.json')).sort() : [];
if (!names.length) issues.push({ level: 'error', code: 'no_parts', at: folder, message: 'no part files found' });

for (const name of names) {
  let part: unknown;
  try {
    part = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8').replace(/^\uFEFF/, ''));
  } catch (cause) {
    // V8 quotes the source around a syntax error, so only the position is passed on.
    const position = String(cause).match(/position (\d+)(?: \(line (\d+) column (\d+)\))?/);
    issues.push({ level: 'error', code: 'json', at: name, message: position ? `invalid JSON at ${position[2] ? `line ${position[2]} column ${position[3]}` : `position ${position[1]}`}` : 'invalid JSON' });
    continue;
  }
  if (!part || typeof part !== 'object' || Array.isArray(part)) {
    issues.push({ level: 'error', code: 'json', at: name, message: 'the top level must be an object' });
    continue;
  }
  for (const [key, value] of Object.entries(part)) {
    const existing = merged[key];
    if (existing === undefined) { merged[key] = value; origin[key] = name; }
    else if (Array.isArray(existing) && Array.isArray(value)) merged[key] = [...existing, ...value];
    else issues.push({ level: 'error', code: 'dup_key', at: `${name}:${key}`, message: `already defined in ${origin[key]}` });
  }
}

const { file, issues: shape } = parseCase(merged);
issues.push(...shape);
if (file && file.id !== caseId) issues.push({ level: 'error', code: 'case_id', at: 'id', message: `must be ${caseId}` });
const solved = file ? solveCase(file) : undefined;
if (file && solved) issues.push(...validateCase(file), ...solved.issues);
// The case can also be played as one of its suspects (classic mode), which has a few demands of its own.
if (file && file.theme !== 'tutorial' && !issues.some(issue => issue.level === 'error')) {
  const refuse = (at: string, message: string): void => { issues.push({ level: 'error', code: 'classic', at, message }); };
  const { scenario, problems } = parseScenario(toScenario(file, null));
  // In the classic mode the `intro` of a character is called `publicInfo`.
  for (const { at, message } of problems) refuse(at.replace('publicInfo', 'intro'), message);
  for (const { code, message } of scenario ? analyzeSolvability(scenario) : []) refuse(code, message);
}

const errors = issues.filter(issue => issue.level === 'error');
const warnings = issues.filter(issue => issue.level === 'warning');
const target = path.join(ROOT, 'data/cases', `${caseId}.json`);
const written = Boolean(file) && !errors.length && args.includes('--write');
if (written) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(file)}\n`);
  execFileSync(process.execPath, [path.join(import.meta.dirname, 'bundle.mjs')]);
}

if (args.includes('--json')) {
  console.log(JSON.stringify({ caseId, errors: errors.length, warnings: warnings.length, counts: file ? countCase(file) : null, waves: solved?.waves, held: solved?.held, issues, written }));
} else {
  console.log(`${caseId}: ${errors.length} errors, ${warnings.length} warnings${written ? `, written to ${path.relative(ROOT, target)}` : ''}`);
  if (file && solved) {
    console.log(`  counts  ${Object.entries(countCase(file)).map(([key, n]) => `${key} ${n}`).join(', ')}`);
    console.log(`  waves   act 1: ${solved.waves.act1.join(' ')}${solved.waves.act2.length ? ` | act 2: ${solved.waves.act2.join(' ')}` : ''}`);
    console.log(`  cards   ${solved.held.act1} of ${solved.held.total} by the end of act 1, ${solved.held.end} by the end`);
  }
  // A single mistake in a list repeats many times over; show the first few of each kind.
  const show = (list: Issue[], perCode: number): void => {
    const seen: Record<string, number> = {};
    for (const issue of list) {
      seen[issue.code] = (seen[issue.code] ?? 0) + 1;
      if (seen[issue.code] <= perCode) console.log(`  ${issue.level} ${issue.code} at ${issue.at}: ${issue.message}`);
    }
    for (const [code, n] of Object.entries(seen)) if (n > perCode) console.log(`  … ${n - perCode} more ${code}`);
  };
  show(errors, 25);
  if (args.includes('--warnings') || !errors.length) show(warnings, 12);
}
process.exitCode = errors.length ? 1 : 0;
