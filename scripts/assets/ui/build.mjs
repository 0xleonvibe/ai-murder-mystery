// Renders every material of the interface into public/ui, and the paper outlines (cuts.css), icons (icons.json) and
// shapes of the stamps (stamps.json) into components/kit.
//
//   node scripts/assets/ui/build.mjs              everything
//   node scripts/assets/ui/build.mjs paper stamps only these
//
// Needs node and sharp, nothing else. Glyph shapes are frozen in glyphs.json (see there for their origin).
import { cloth } from './cloth.mjs';
import { cuts } from './cuts.mjs';
import { icons } from './icons.mjs';
import { ink, metal } from './metal.mjs';
import { pages, paper, pencil } from './paper.mjs';
import { cords, threads } from './rope.mjs';
import { shadows } from './shadows.mjs';
import { stamps } from './stamps.mjs';
import { dust, scraps, tear } from './tear.mjs';

const RECIPES = { cuts, icons, shadows, paper, pages, pencil, cloth, metal, ink, cords, threads, stamps, tear, scraps, dust };

const wanted = process.argv.slice(2);
const unknown = wanted.filter(name => !(name in RECIPES));
if (unknown.length) {
  console.error(`unknown: ${unknown.join(', ')}\nchoose from: ${Object.keys(RECIPES).join(' ')}`);
  process.exit(2);
}
for (const name of wanted.length ? wanted : Object.keys(RECIPES)) await RECIPES[name]();
