// Shared by the asset builders: files named by content hash (so they can be cached forever and a name never reveals
// what is in it), a cache that remembers which source produced which result, and the art brief of a case.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function hashedFolder(folder, prefix) {
  const used = new Set();
  return {
    put(bytes, extension) {
      const name = `${createHash('sha256').update(bytes).digest('hex').slice(0, 20)}${extension}`;
      used.add(name);
      const file = path.join(folder, name);
      if (!fs.existsSync(file)) {
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(file, bytes);
      }
      return `${prefix}/${name}`;
    },
    /** Marks a file from an earlier build as still wanted; false when it has gone missing. */
    keep(src) {
      const name = path.posix.basename(src);
      used.add(name);
      return fs.existsSync(path.join(folder, name));
    },
    /** Deletes results of earlier builds that nothing refers to any more. The folder belongs to the builder alone. */
    sweep() {
      const stale = fs.existsSync(folder) ? fs.readdirSync(folder).filter(name => /^[0-9a-f]{20}\.\w+$/.test(name) && !used.has(name)) : [];
      for (const name of stale) fs.unlinkSync(path.join(folder, name));
      return stale.length;
    },
  };
}

/** `version` changes whenever the processing changes, which rebuilds everything. */
export function buildCache(file, version) {
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const entries = old.version === version ? old.entries : {};
  const next = {};
  const stamp = sources => sources.map(source => { const { mtimeMs, size } = fs.statSync(source); return `${Math.round(mtimeMs)}:${size}`; }).join('|');
  return {
    get(key, sources) {
      const entry = entries[key];
      if (!entry || entry.stamp !== stamp(sources)) return undefined;
      next[key] = entry;
      return entry.value;
    },
    set(key, sources, value) { next[key] = { stamp: stamp(sources), value }; },
    save() {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ version, entries: next }));
    },
  };
}

export const sortKeys = value => (value && typeof value === 'object' && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])]))
  : value);

/** Runs async jobs a few at a time; a failing job is reported and does not stop the others. */
export async function runAll(jobs, width, onError) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.max(1, width) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try { await job(); } catch (error) { onError(error); }
    }
  }));
}

/** The server only knows the data files listed in lib/cases/bundle.generated.ts. */
export const refreshCaseList = () => execFileSync(process.execPath, [path.resolve(import.meta.dirname, '../case/bundle.mjs')]);

/** What the painter is told (docs/design/ART-BRIEF.md). The case used for development keeps its brief with the tests. */
export function readBrief(caseId) {
  const file = caseId === 'mini-case' ? 'tests/fixtures/mini-art.json' : `content/cases/${caseId}/art.json`;
  return JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../..', file), 'utf8'));
}
