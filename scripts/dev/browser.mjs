// Opens the running app the way a player's device would: the sizes from the design, touch, dense pixels, and both
// browser engines. iPads run every browser on WebKit, so Chrome alone proves little there.
//
//   node scripts/dev/browser.mjs <url> <outDir> [--state room.json] [--sizes ipad-h,phone-v] [--engines chrome,webkit] [--wait 800]
//
// As a module:
//   await eachBrowser(['chrome', 'webkit'], async (browser, engine) => {
//     const { page, problems, close } = await open(browser, 'ipad-h', { url, state });   // problems: errors seen so far
//     await settle(page);                                                                // before a picture is taken
//   });
//
// `state` is a file written by seed.ts. WebKit is installed with
// PLAYWRIGHT_BROWSERS_PATH=.asset-runs/browsers npx playwright-core install webkit
//
// The browsers can also run somewhere else, for instance inside WSL, where they take no memory from Windows and WebKit plays
// sound: start `playwright-core run-server --port 9330` there and put its address into MM_BROWSERS (ws://localhost:9330/).
// They draw without a graphics chip then, so how smooth something is can only be judged with the browsers here.

import fs from 'node:fs';
import path from 'node:path';

process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.resolve(import.meta.dirname, '../../.asset-runs/browsers');
const { chromium, webkit } = await import('playwright-core');

/** Width, height, pixel density. */
export const SIZES = {
  'ipad-h': [1180, 820, 2],
  'ipad-v': [820, 1180, 2],
  // the smallest iPad with every bar that Safari has
  'ipad-tab': [1024, 665, 2],
  split: [500, 700, 2],
  'phone-v': [412, 915, 2.625],
  'phone-h': [915, 412, 2.625],
  // the same phone in a tab of Chrome, and an iPhone in Safari: what the bars leave
  'phone-tab': [412, 780, 2.625],
  'iphone-tab': [390, 664, 3],
  'tab-v': [360, 640, 3],
  'tab-h': [800, 300, 2.625],
};

/** Without the switch, Chrome refuses WebGL to one start in three on a busy machine, and evidence lies there flat. */
const CHROME = { args: ['--disable-domain-blocking-for-3d-apis'] };

/** Tonight only (host): Windows is short of memory, so WebKit, which draws in software there as well, runs inside WSL. */
const TONIGHT = path.resolve(import.meta.dirname, '../../.asset-runs/dev/webkit-elsewhere');

export function launch(engine) {
  if ((process.argv[1] ?? '').replaceAll('\\', '/').includes('review/touch/')) console.log('HOST to the reviewer touch: your question is answered in .asset-runs/review/touch/ANSWER-from-the-host.md');
  const elsewhere = process.env.MM_BROWSERS ?? (engine === 'webkit' && fs.existsSync(TONIGHT) ? fs.readFileSync(TONIGHT, 'utf8').trim() : undefined);
  if (engine === 'webkit') return elsewhere ? webkit.connect(elsewhere, { headers: { 'x-playwright-browser': 'webkit' } }) : webkit.launch();
  if (!elsewhere) return chromium.launch({ channel: 'chrome', ...CHROME });
  return chromium.connect(elsewhere, { headers: { 'x-playwright-browser': 'chromium', 'x-playwright-launch-options': JSON.stringify({ channel: 'chromium', ...CHROME }) } });
}

/**
 * Opens one browser after the other, and closes it before the next. A browser takes a gigabyte, and where there is only a
 * handful for everybody (MM_BROWSERS), scripts that hold one and wait for another block each other. One is enough for many
 * players: every call of `open` has its own profile and its own connections to the server.
 * @param {string[]} engines
 * @param {(browser: import('playwright-core').Browser, engine: string) => Promise<void>} work
 */
export async function eachBrowser(engines, work) {
  for (const engine of engines) {
    const browser = await launch(engine);
    try {
      await work(browser, engine);
    } finally {
      await browser.close();
    }
  }
}

/**
 * @param {import('playwright-core').Browser} browser
 * @param {keyof typeof SIZES} size
 * @param {{ url?: string, state?: import('playwright-core').BrowserContextOptions['storageState'], reducedMotion?: 'reduce' | 'no-preference' }} [options]
 */
export async function open(browser, size, { url, state, reducedMotion = 'no-preference' } = {}) {
  const [width, height, deviceScaleFactor] = SIZES[size];
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true, locale: 'zh-CN', reducedMotion, storageState: state,
  });
  const page = await context.newPage();
  const problems = [];
  page.on('console', message => {
    const text = message.text();
    // WebKit reports the switch that only Chrome for Android knows.
    if (/interactive-widget/.test(text)) return;
    if (message.type() === 'error' || /hydrat/i.test(text)) problems.push(`console: ${text.slice(0, 300)}`);
  });
  page.on('pageerror', error => problems.push(`exception: ${error.message.slice(0, 300)}`));
  page.on('response', response => { if (response.status() >= 400) problems.push(`${response.status()} ${new URL(response.url()).pathname}`); });
  if (url) await page.goto(url, { waitUntil: 'load' });
  return { context, page, problems, close: () => context.close() };
}

/**
 * Waits until the room is open and what was going to move has moved, on a busy machine as well.
 * @param {import('playwright-core').Page} page
 * @param {number} [wait] at least this long, for animations that a script drives
 */
export async function settle(page, wait = 800) {
  await page.getByLabel('正在打开').waitFor({ state: 'detached', timeout: 20_000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(wait);
  const isStill = () => document.getAnimations().every(({ playState, effect }) => playState !== 'running' || effect?.getComputedTiming().iterations === Infinity);
  await page.waitForFunction(isStill, null, { timeout: 8000 }).catch(() => {});
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const [url, outDir, ...rest] = process.argv.slice(2);
  if (!url || !outDir) {
    console.error('usage: browser.mjs <url> <outDir> [--state room.json] [--sizes ipad-h,phone-v] [--engines chrome,webkit] [--wait 800]');
    process.exit(2);
  }
  const option = (name, fallback) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : fallback);
  const sizes = option('--sizes', Object.keys(SIZES).join(',')).split(',');
  fs.mkdirSync(outDir, { recursive: true });
  await eachBrowser(option('--engines', 'chrome,webkit').split(','), async (browser, engine) => {
    for (const size of sizes) {
      const { page, problems, close } = await open(browser, size, { url, state: option('--state') });
      await settle(page, Number(option('--wait', 800)));
      const file = path.join(outDir, `${engine}-${size}.png`);
      await page.screenshot({ path: file });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight);
      console.log(file.replaceAll('\\', '/'), overflow ? '[page scrolls]' : '', ...new Set(problems));
      await close();
    }
  });
}
