// lib/client/preload.ts: two downloads and one decoding at a time, never too many pictures, and no trouble when one does
// not arrive.
// Run: node --experimental-strip-types tests/client-preload.test.ts

import { pass, settle } from './client-browser.ts';

import { imageFor, preload, release } from '../lib/client/preload.ts';
import { check, finish } from './support/check.ts';

/** Does nothing by itself: the test says when it has arrived and when it is decoded. */
class FakeImage {
  static sent: FakeImage[] = [];
  static asked: string[] = [];
  static decoding: FakeImage[] = [];
  static inMemory: string[] = [];

  complete = false;
  onload = () => {};
  onerror = () => {};
  decoded = () => {};
  url = '';

  set src(url: string) {
    if (!url) {
      FakeImage.inMemory = FakeImage.inMemory.filter(kept => kept !== this.url);
      this.fail();
      return;
    }
    this.url = url;
    FakeImage.sent.push(this);
    FakeImage.asked.push(url);
  }
  arrive(): void {
    if (!this.url) return;
    this.complete = true;
    this.onload();
  }
  fail(): void {
    this.url = '';
    this.complete = true;
    this.onerror();
  }
  decode(): Promise<void> {
    if (!this.url) return Promise.reject(new Error('EncodingError'));
    FakeImage.decoding.push(this);
    return new Promise(resolve => {
      this.decoded = () => {
        FakeImage.inMemory.push(this.url);
        resolve();
      };
    });
  }
}
Object.assign(globalThis, { Image: FakeImage });

const sent = () => FakeImage.asked.join();
const decoding = () => FakeImage.decoding.map(({ url }) => url).join();
const inMemory = () => FakeImage.inMemory.join();
function clear(): void {
  FakeImage.sent = [];
  FakeImage.asked = [];
  FakeImage.decoding = [];
  FakeImage.inMemory = [];
}
/** The browser gets through everything that is asked of it. */
async function loadAll(): Promise<void> {
  for (let i = 0; await settle(), i < FakeImage.sent.length; i += 1) FakeImage.sent[i].arrive();
  for (let i = 0; await settle(), i < FakeImage.decoding.length; i += 1) FakeImage.decoding[i].decoded();
}

{
  let ready = false;
  void preload(['a', 'b', 'c', 'd']).then(() => { ready = true; });
  await settle();
  check('two are fetched at a time', sent() === 'a,b', sent());
  const [a, b] = FakeImage.sent;
  b.arrive();
  await settle();
  check('whichever arrives first makes room for the next', sent() === 'a,b,c' && decoding() === 'b', `${sent()} | ${decoding()}`);
  a.arrive();
  await settle();
  check('one is decoded at a time', sent() === 'a,b,c,d' && decoding() === 'b', `${sent()} | ${decoding()}`);
  b.decoded();
  await settle();
  check('and then the next', decoding() === 'b,a', decoding());
  a.decoded();
  const [, , c, d] = FakeImage.sent;
  c.fail();
  d.arrive();
  await settle();
  check('a broken picture does not stop the others', decoding() === 'b,a,d' && !ready, decoding());
  d.decoded();
  await settle();
  check('ready when all have had their turn', ready);

  await preload(['a']);
  check('a picture that is held is not loaded again', FakeImage.sent.length === 4);
  release(['a', 'b', 'c', 'd']);
  await settle();
  check('it stays as long as somebody holds it', inMemory() === 'a', inMemory());
  release(['a']);
  await preload(['a']);
  check('a change of screen in the same moment keeps it', FakeImage.sent.length === 4 && inMemory() === 'a');
  release(['a', 'unknown']);
  await settle();
  check('then it goes', inMemory() === '', inMemory());
}
{
  clear();
  let isGivenUp = false;
  void preload(['slow']).then(() => { isGivenUp = true; });
  void preload(['stuck', 'x', 'y']);
  await settle();
  release(['x']);
  await pass(7900);
  check('a slow picture gets eight seconds', sent() === 'slow,stuck' && !isGivenUp, sent());
  await pass(200);
  check('then the next one starts, without those nobody wants any more', isGivenUp && sent() === 'slow,stuck,y', sent());
  FakeImage.sent[2].arrive();
  await settle();
  check('one that is still on its way does not keep others from being decoded', decoding() === 'y', decoding());
  await loadAll();
  release(['slow', 'stuck', 'y']);
  await settle();
}
{
  clear();
  void preload(['left', 'behind', 'next']);
  await settle();
  release(['left']);
  await settle();
  check('a picture that is let go on its way makes room at once', sent() === 'left,behind,next', sent());
  await loadAll();
  release(['behind', 'next']);
  await settle();
}
{
  clear();
  const many = Array.from({ length: 13 }, (_, i) => `n${i}`);
  void preload(many);
  await loadAll();
  check('never more than ten', inMemory() === many.slice(3).join(), inMemory());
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
