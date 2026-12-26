// Renders the pictures of the stage performances (lamps, light, ink) into public/ui/stage.
//
//   node scripts/assets/ui/stage/build.mjs            everything
//   node scripts/assets/ui/stage/build.mjs lamps      only these
import { lamps } from './lamps.mjs';
import { beam, halo, smoke } from './light.mjs';
import { paleInk } from './type.mjs';

const RECIPES = { lamps, halo, beam, smoke, paleInk };

const wanted = process.argv.slice(2);
const unknown = wanted.filter(name => !(name in RECIPES));
if (unknown.length) {
  console.error(`unknown: ${unknown.join(', ')}\nchoose from: ${Object.keys(RECIPES).join(' ')}`);
  process.exit(2);
}
for (const name of wanted.length ? wanted : Object.keys(RECIPES)) await RECIPES[name]();
