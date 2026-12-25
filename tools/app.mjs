#!/usr/bin/env node
// Drive the real app in a headless browser and take screenshots.
//
//   node tools/app.mjs --url "/?guest=Aiko&time=2026-12-31T20:00:00-05:00" --size 390x844 --wait 3 --out .shots/app.png
//   node tools/app.mjs --url "/?guest=Aiko" --steps steps.mjs          // export default async ({ page, shot, wait, log }) => { ... }
//
//   --size WxH (several with commas: 390x844,1440x900 gives out-390x844.png ...)   --dpr 1   --wait seconds after the frost melts (default 2)
//   --base http://localhost:5210   --tz America/New_York   --keep-frost 1 (do not wait for the melt)   --quality low|medium|high (default low, for speed)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { place } from './place.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is missing: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}
const a = {};
for (let i = 2; i < process.argv.length; i++)
  if (process.argv[i].startsWith('--')) {
    const k = process.argv[i].slice(2);
    a[k] = process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] == null ? '1' : process.argv[++i];
  }
const base = a.base || process.env.HARNESS || 'http://localhost:5210';
const sizes = (a.size || '1440x900').split(',').map((s) => s.split('x').map(Number));
const out = resolve(a.out || '.shots/app.png');
mkdirSync(dirname(out), { recursive: true });
const free = await place(); // only a few software-rendered browsers at once on this machine
const browser = await chromium.launch();
try {
  for (const [w, h] of sizes) {
    const cx = await browser.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: Number(a.dpr || 1),
      timezoneId: a.tz || 'America/New_York',
      hasTouch: w < 600,
      isMobile: w < 600,
      reducedMotion: a.calm ? 'reduce' : 'no-preference',
    });
    const page = await cx.newPage();
    await page.addInitScript(() =>
      new MutationObserver(() => document.querySelector('vite-error-overlay')?.remove()).observe(document, {
        childList: true,
        subtree: true,
      }),
    ); // a file somebody is just writing must not cover the picture
    const logs = [];
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text())) logs.push(`${m.type()}: ${m.text().slice(0, 700)}`);
    });
    page.on('pageerror', (e) => logs.push(`pageerror: ${e.stack?.split('\n').slice(0, 5).join('\n')}`));
    let url = base + (a.url || '/?guest=Aiko&walk=off');
    if (!/quality=/.test(url)) url += (url.includes('?') ? '&' : '?') + `quality=${a.quality || 'low'}`;
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'load', timeout: 90000 });
    if (!a['keep-frost'])
      await page.evaluate(
        () =>
          new Promise((res) => {
            const go = () =>
              window.ctx ? (window.ctx.entered ? res() : window.ctx.bus.once('entered', () => res())) : setTimeout(go, 100);
            go();
            setTimeout(res, 70000);
          }),
      );
    const wait = (s) => page.waitForTimeout(s * 1000);
    const name = (tag) => out.replace(/(\.\w+)$/, `${sizes.length > 1 ? `-${w}x${h}` : ''}${tag ? `-${tag}` : ''}$1`);
    const shot = async (tag = '') => {
      const f = name(tag);
      await page.screenshot({ path: f, type: /\.jpe?g$/.test(f) ? 'jpeg' : 'png', ...(/\.jpe?g$/.test(f) ? { quality: 88 } : {}) });
      console.log(`wrote ${f}`);
      return f;
    };
    if (a.steps) {
      const m = await import(pathToFileURL(resolve(a.steps)).href);
      await m.default({ page, shot, wait, log: console.log, w, h, context: cx, browser });
    } else {
      await wait(Number(a.wait ?? 2));
      await shot();
    }
    const st = await page
      .evaluate(() => window.ctx && { ...window.ctx.engine.stats, failed: window.ctx.failed, tier: window.ctx.view.tier })
      .catch(() => null);
    console.log(`${w}x${h}: ${((Date.now() - t0) / 1000).toFixed(1)} s total`, JSON.stringify(st));
    if (logs.length) console.log('--- console\n' + [...new Set(logs)].slice(0, 12).join('\n'));
    await cx.close();
  }
} finally {
  await browser.close();
  free();
}
