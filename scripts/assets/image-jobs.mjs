// Turns a case's spoiler-free art brief (content/cases/<id>/art.json) into a job list for run-jobs.mjs.
//
//   node scripts/assets/image-jobs.mjs <caseId> <theme>
//   node scripts/assets/run-jobs.mjs .asset-runs/<caseId>.jobs.json --concurrency 8
//
// Prints counts only. The shared look lives here so that every case reads as one game.

import fs from 'node:fs';
import path from 'node:path';

import { readBrief } from './store.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const [caseId, theme] = process.argv.slice(2);
const THEMES = {
  tutorial: 'Lighting key: warm late light against cool shadow, gentle and inviting.',
  storm: 'Lighting key: cold blue snowlight against warm amber lamplight, isolated and hushed.',
  tang: 'Lighting key: candle and lantern gold against ink-dark shadow, accents of vermilion and aged jade, historically grounded Tang dynasty architecture, furniture and clothing.',
  shanghai: 'Lighting key: rain-wet teal night against tungsten amber, cigarette-era haze, authentic early-1930s Shanghai interiors, tailoring and art deco detail.',
};
if (!caseId || !THEMES[theme]) {
  console.error(`usage: image-jobs.mjs <caseId> <${Object.keys(THEMES).join('|')}>`);
  process.exit(2);
}

const art = readBrief(caseId);

/** The brief is written by hand next to the case; whatever it forgets would be a blank spot in the game. */
const compiled = path.join(ROOT, 'data/cases', `${caseId}.json`);
const foundIn = new Map(); // evidence id → the scene it is picked up in
if (fs.existsSync(compiled)) {
  const file = JSON.parse(fs.readFileSync(compiled, 'utf8'));
  for (const scene of file.scenes) for (const hotspot of scene.hotspots) for (const id of hotspot.gives?.evidence ?? []) foundIn.set(id, scene.id);
  const compare = (what, wanted, given) => [
    ...wanted.filter(id => !given.includes(id)).map(id => `${what}: ${id} is missing`),
    ...given.filter(id => !wanted.includes(id)).map(id => `${what}: ${id} is not in the case`),
  ];
  const gaps = [
    ...compare('scene', file.scenes.map(s => s.id), Object.keys(art.scenes)),
    ...file.scenes.flatMap(s => compare(`object in ${s.id}`, s.hotspots.map(h => h.id), (art.scenes[s.id]?.objects ?? []).map(o => o.id))),
    ...compare('character', [...file.characters.map(c => c.id), file.assistant.id], Object.keys(art.characters)),
    ...compare('evidence', file.evidence.map(e => e.id), Object.keys(art.evidence)),
    ...file.characters.flatMap(c => compare(`expression of ${c.id}`, ['smile', 'guarded', 'angry', 'sorrow', 'shock', 'broken'], Object.keys(art.characters[c.id]?.expressions ?? {}).filter(e => e !== 'neutral'))),
    ...compare('picture', ['keyart', 'victim', ...(file.interlude ? ['interlude'] : [])], ['keyart', 'victim', 'interlude'].filter(key => art[key])),
  ];
  for (const gap of gaps) console.log(`  ${gap}`);
}
const LOOK = 'Style: cinematic painterly digital illustration, visible confident brushwork, rich value structure, film-noir lighting, premium narrative-game art. NOT photorealistic, NOT anime, NOT 3D render.';
const NEVER = 'No text, no letters, no readable writing, no watermark, no logo, no frame, no blood, no injury.';
const world = `${art.style} ${THEMES[theme]}`;
const raw = name => `.asset-runs/raw/${caseId}/${name}.png`;
const jobs = [];
const add = (name, prompt, extra = {}) => {
  jobs.push({ id: `${caseId}/${name}`, type: 'image', out: raw(name), prompt, ...extra });
  return `${caseId}/${name}`;
};
const plate = (use, prompt, framing) => [
  `Asset: ${use}, landscape 3:2.`, prompt, `World: ${world}`, framing, LOOK, NEVER,
].join('\n');

add('keyart', plate('title key art of a premium detective game', art.keyart.prompt,
  'Framing: striking silhouette and depth, one clear focal point, a calm darker area on the right third for a title.'));
if (art.interlude) {
  add('interlude', plate('story illustration', art.interlude.prompt, 'Framing: cinematic wide shot, calm darker lower third for subtitles.'));
}

for (const [id, scene] of Object.entries(art.scenes)) {
  const objects = scene.objects.map((o, i) => `${i + 1}. ${o.look} — ${o.where}`).join('\n');
  add(`scenes/${id}`, [
    'Asset: full-bleed explorable background for a detective game, landscape 3:2.',
    scene.prompt,
    `Every one of these objects must be clearly visible, recognisable, separated from the others and placed as stated:\n${objects}`,
    `World: ${world}`,
    'Framing: eye-level wide interior or exterior view, no people, objects well spaced across the full width, the lowest fifth of the image calm and dark for the interface.',
    LOOK, NEVER,
  ].join('\n'));
}

const BODY = 'Composition: three-quarter view, from mid-thigh up, whole head and hair inside the frame with a small margin above, centred, clean silhouette. Lighting: cool key light from the left, warm rim light from the right. Genuinely transparent background. Fully clothed adult. An original fictional person, not resembling any celebrity.';
for (const [id, person] of Object.entries(art.characters)) {
  const base = add(`sprites/${id}/neutral`, [
    'Asset: standing character sprite for a premium visual-novel detective game, tall portrait 2:3.',
    person.prompt, 'Expression: neutral, at rest, the inner life only just visible.', `World: ${world}`, BODY, LOOK, NEVER,
  ].join('\n'), { transparent: true });
  for (const [emotion, text] of Object.entries(person.expressions ?? {})) {
    if (emotion === 'neutral') continue;
    add(`sprites/${id}/${emotion}`, [
      'Asset: expression variant for a visual-novel sprite set.',
      'The reference image is the neutral sprite. Produce the SAME person: identical face, age, hairstyle, outfit, accessories, body pose, camera distance, framing, scale and lighting. Keep the head at the same position and size in the frame.',
      `Change ONLY the facial expression and a very slight tension in neck and shoulders: ${text}`,
      'Genuinely transparent background. Identical painterly style.', NEVER,
    ].join('\n'), { transparent: true, refs: [raw(`sprites/${id}/neutral`)], needs: [base] });
  }
}
if (art.victim) {
  add('victim', plate('framed-portrait style painting of a person when alive, bust length', art.victim.prompt,
    'Framing: centred bust portrait, dignified, dark plain backdrop. An original fictional adult.'));
}

for (const [id, item] of Object.entries(art.evidence)) {
  const scene = foundIn.get(id);
  add(`evidence/${id}`, [
    'Asset: single evidence item for an inventory close-up, square 1:1.', item.prompt, `World: ${world}`,
    ...(scene ? ['The reference image shows the room the item was found in. If the item can be seen there, paint that very item: same material, colours, shape and wear. Do not paint the room.'] : []),
    'Framing: the object alone, centred, filling about 80 percent of the frame, three-quarter view from slightly above, crisp readable detail, soft directional light. Genuinely transparent background, no surface, no cast shadow, no hands.',
    LOOK, NEVER,
  ].join('\n'), { transparent: true, ...(scene ? { refs: [raw(`scenes/${scene}`)], needs: [`${caseId}/scenes/${scene}`] } : {}) });
}
for (const [id, ending] of Object.entries(art.endings ?? {})) {
  add(`endings/${id}`, plate('ending illustration', ending.prompt, 'Framing: cinematic wide shot with emotional clarity, calm darker lower third for text.'));
}

fs.writeFileSync(path.join(ROOT, `.asset-runs/${caseId}.jobs.json`), JSON.stringify(jobs, null, 1));
const count = prefix => jobs.filter(job => job.id.startsWith(`${caseId}/${prefix}`)).length;
console.log(`${caseId}: ${jobs.length} images (${count('scenes/')} scenes, ${count('sprites/')} sprites, ${count('evidence/')} evidence, ${count('endings/')} endings)`);
