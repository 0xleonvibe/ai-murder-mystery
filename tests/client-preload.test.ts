// lib/client/preload.ts: one picture at a time, never too many, and no trouble when one does not arrive.
// Run: node --experimental-strip-types tests/client-preload.test.ts

import { pass, settle } from './client-browser.ts';

import { imageFor, preload, release } from '../lib/client/preload.ts';
import { check, finish } from './support/check.ts';

class FakeImage {
  static loading: FakeImage[] = [];
  static loaded: string[] = [];
  src = '';
  finish = () => {};
  fail = () => {};
  decode(): Promise<void> {
    FakeImage.loading.push(this);
    return new Promise((resolve, reject) => {
      this.finish = () => { FakeImage.loaded.push(this.src); resolve(); };
      this.fail = () => reject(new Error('EncodingError'));
    });
  }
  removeAttribute(): void { FakeImage.loaded = FakeImage.loaded.filter(src => src !== this.src); }
}
Object.assign(globalThis, { Image: FakeImage });

const started = () => FakeImage.loading.map(image => image.src).join();
/** The browser gets through everything that is asked of it. */
async function loadAll(): Promise<void> {
  for (let done = 0; await settle(), done < FakeImage.loading.length; done += 1) FakeImage.loading[done].finish();
}

{
  let ready = false;
  void preload(['a', 'b', 'c']).then(() => { ready = true; });
  await settle();
  check('one at a time', started() === 'a');
  FakeImage.loading[0].finish();
  await settle();
  FakeImage.loading[1].fail();
  await settle();
  check('a broken picture does not stop the others', started() === 'a,b,c' && !ready);
  FakeImage.loading[2].finish();
  await settle();
  check('ready when all have had their turn', ready);

  await preload(['a']);
  check('a picture that is held is not loaded again', FakeImage.loading.length === 3);
  release(['a', 'b', 'c']);
  await settle();
  check('it stays as long as somebody holds it', FakeImage.loaded.join() === 'a');
  release(['a']);
  const again = preload(['a']);
  await again;
  check('a change of screen in the same moment keeps it', FakeImage.loading.length === 3 && FakeImage.loaded.join() === 'a');
  release(['a', 'unknown']);
  await settle();
  check('then it goes', FakeImage.loaded.length === 0);
}
{
  FakeImage.loading = [];
  void preload(['slow', 'x', 'y']);
  await settle();
  release(['x']);
  let gave_up = false;
  void preload(['slow']).then(() => { gave_up = true; });
  await pass(7900);
  check('a slow picture gets eight seconds', !gave_up);
  await pass(200);
  check('then the next one starts, without those nobody wants any more', gave_up && started() === 'slow,y');
  FakeImage.loading[1].finish();
  release(['slow', 'slow', 'y']);
  await settle();
}
{
  FakeImage.loading = [];
  FakeImage.loaded = [];
  const many = Array.from({ length: 13 }, (_, i) => `n${i}`);
  void preload(many);
  await loadAll();
  check('never more than ten', FakeImage.loaded.join() === many.slice(3).join(), FakeImage.loaded.join());
}
{
  const asset = { src: 'big', sm: 'small', w: 2000, h: 1000 };
  const at = (pixelRatio: number, width: number) => {
    Object.assign(globalThis, { devicePixelRatio: pixelRatio });
    return imageFor(asset, width);
  };
  check('a thumbnail uses the half-size file', at(2, 300) === 'small' && at(1, 1000) === 'small');
  check('a full screen does not', at(2, 1180) === 'big');
  check('very dense screens count as two', at(3, 500) === 'small');
  check('without a half-size file there is no choice', imageFor({ src: 'only', w: 2000, h: 1000 }, 10) === 'only');
}

finish();
