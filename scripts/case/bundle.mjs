// Tells the server which compiled cases exist: writes lib/cases/bundle.generated.ts, one static import per data file.
// The bundler then packs the data into the server build, so nothing has to be copied or read at run time.
//
//   node scripts/case/bundle.mjs           after a file was added to or removed from data/cases or data/assets
//   node scripts/case/bundle.mjs --check   writes nothing, exit code 1 when the list is out of date

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TARGET = path.join(ROOT, 'lib/cases/bundle.generated.ts');

const folder = path.join(ROOT, 'data/cases');
const names = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
const ids = names.filter(name => /^[a-z][a-z0-9-]+\.json$/.test(name)).map(name => name.slice(0, -'.json'.length)).sort();

const imports = [];
/** Imports a data file and returns the name it has in the generated module, or `null` when there is no such file. */
function bring(id, kind, file) {
  if (!fs.existsSync(path.join(ROOT, file))) return 'null';
  const name = `${id.replaceAll('-', '_')}_${kind}`;
  imports.push(`import ${name} from '../../${file}' with { type: 'json' };\n`);
  return name;
}
const entries = ids.map(id => {
  const file = bring(id, 'file', `data/cases/${id}.json`);
  const assets = bring(id, 'assets', `data/assets/${id}.json`);
  const rects = bring(id, 'rects', `data/assets/${id}.rects.json`);
  const voices = bring(id, 'voices', `data/assets/${id}.voices.json`);
  return `  { id: '${id}', file: ${file}, assets: ${assets}, rects: ${rects}, voices: ${voices} },\n`;
});

const source = `// Written by scripts/case/bundle.mjs, do not edit. SERVER-ONLY: the case files hold the solutions.

${imports.join('')}${imports.length ? '\n' : ''}/** \`unknown\` keeps authored text out of inferred types and compiler messages; the registry checks the contents. */
export const caseData: { id: string; file: unknown; assets: unknown; rects: unknown; voices: unknown }[] = [
${entries.join('')}];
`;

// Git may check the file out with CRLF.
const current = fs.existsSync(TARGET) ? fs.readFileSync(TARGET, 'utf8').replaceAll('\r\n', '\n') : '';
if (current === source) {
  console.log(`Case list is up to date (${ids.length})`);
} else if (process.argv.includes('--check')) {
  console.error('lib/cases/bundle.generated.ts is out of date, run: node scripts/case/bundle.mjs');
  process.exitCode = 1;
} else {
  fs.writeFileSync(TARGET, source);
  console.log(`Case list written (${ids.length})`);
}
