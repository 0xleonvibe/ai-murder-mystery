// Shows pictures to codex, with circles on them, and asks about those.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import sharp from 'sharp';

// It keeps the files open that it has read. On Windows they could not be written again in the next round.
sharp.cache(false);

/** The answer to a question about `images`, in the shape of `schema`. The files that go to and fro stay in `folder`. */
export function ask(folder, prompt, images, schema) {
  const [shape, out] = ['schema.json', 'answer.json'].map(name => path.join(folder, name));
  fs.writeFileSync(shape, JSON.stringify(schema));
  fs.rmSync(out, { force: true });
  return new Promise((resolve, reject) => {
    const args = ['exec', '--json', '--skip-git-repo-check', '-c', 'model_reasoning_effort="medium"', '--output-schema', shape, '-o', out, ...images.flatMap(image => ['-i', image]), '-'];
    const child = spawn('codex', args, { cwd: folder, stdio: ['pipe', 'ignore', 'ignore'], shell: process.platform === 'win32', windowsHide: true });
    child.on('error', reject);
    child.on('close', () => (fs.existsSync(out) ? resolve(JSON.parse(fs.readFileSync(out, 'utf8'))) : reject(new Error('codex gave no answer'))));
    child.stdin.end(prompt);
  });
}

/** Saves a picture with a red circle and a name at every point. `picture`: from sharp, `size` large. `points`: id → { x, y } in percent. */
export async function circle(picture, size, points, file) {
  const circles = Object.entries(points).map(([id, at]) => {
    const x = (at.x / 100) * size.width, y = (at.y / 100) * size.height;
    return `<circle cx="${x}" cy="${y}" r="13" fill="none" stroke="#ff2020" stroke-width="4"/><circle cx="${x}" cy="${y}" r="2.5" fill="#ff2020"/>`
      + `<rect x="${x + 16}" y="${y - 13}" width="74" height="26" fill="#ff2020"/><text x="${x + 21}" y="${y + 7}" font-size="20" font-weight="bold" font-family="Arial" fill="#fff">${id}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}">${circles.join('')}</svg>`;
  await picture.composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 90 }).toFile(file);
  return file;
}
