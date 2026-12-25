#!/usr/bin/env node
// Brings about every secret by its flag, ?egg=<id>, in the real page, and says which ones burned their brand into the book.
//
//   node tools/eggs.mjs                            all of them, against the dev server on port 5210
//   node tools/eggs.mjs --only tower-flame,chinook --shots .shots/eggs --size 390x844 --base http://localhost:3000
//   node tools/eggs.mjs --chain 1                  one page per worker, secrets one after another: faster, and shows what they leave behind
//
//   --side 2   pages at once      --seconds 60   how long a secret may take      --quality low      --time 2026-12-30T20:15:00
//   --dpr 0.4  pixels per CSS pixel: small, because software rendering is slow and only behaviour counts here (1 with --shots)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { place } from './place.mjs';
import { tidy } from './tidy.mjs';
import { CATALOG } from '../src/eggs/catalog.js';

const a = {};
for (let i = 2; i < process.argv.length; i++)
  if (process.argv[i].startsWith('--')) {
    const k = process.argv[i].slice(2);
    a[k] = process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] == null ? '1' : process.argv[++i];
  }
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright is missing: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}
const base = a.base || process.env.HARNESS || 'http://localhost:5210',
  [w, h] = (a.size || '1000x700').split('x').map(Number),
  limit = Number(a.seconds || 60) * 1000,
  time = a.time || '2026-12-30T20:15:00';
const ids = CATALOG.map((e) => e.id).filter((id) => !a.only || a.only.split(',').includes(id)),
  jobs = [...ids],
  results = [];
if (a.shots) mkdirSync(resolve(a.shots), { recursive: true });
// debug=1: the built page shows its inner state (window.ctx) only then
const address = (egg) =>
  `${base}/?guest=Riley&walk=off&debug=1&quality=${a.quality || 'low'}&time=${encodeURIComponent(time)}${egg ? `&egg=${egg}` : ''}`;

/** Resolves with the seconds until that secret was found, or null. */
const found = (page, id) =>
  page.evaluate(
    ({ id, limit }) =>
      new Promise((done) => {
        const t0 = performance.now(),
          { ctx } = window;
        let off = () => {};
        const end = (v) => {
            off();
            clearTimeout(late);
            done(v);
          },
          late = setTimeout(() => end(null), limit);
        if (ctx.eggs.has(id)) {
          end(0);
          return;
        }
        off = ctx.bus.on('egg:found', (e) => {
          if (e.id === id) end((performance.now() - t0) / 1000);
        });
      }),
    { id, limit },
  );

await Promise.all(
  Array.from({ length: Math.min(jobs.length, Number(a.side || 2)) }, async () => {
    const free = await place(),
      browser = await chromium.launch();
    let page = null,
      logs = [];
    const open = async (egg) => {
      await page?.context().close();
      logs = [];
      const cx = await browser.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: Number(a.dpr || (a.shots ? 1 : 0.4)),
        timezoneId: 'America/Edmonton',
        hasTouch: w < 600,
        isMobile: w < 600,
      });
      page = await cx.newPage();
      await page.addInitScript(tidy);
      page.on('console', (m) => {
        if (m.type() === 'error' || /\[eggs\]/.test(m.text())) logs.push(m.text().slice(0, 240));
      });
      page.on('pageerror', (e) => logs.push(String(e).slice(0, 240)));
      await page.goto(address(egg), { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => window.ctx?.entered, null, { timeout: 180000 });
    };
    try {
      for (let id; (id = jobs.shift());) {
        const r = { id, seconds: null, note: '' },
          t0 = Date.now();
        try {
          if (a.chain) {
            if (!page) await open(null);
            const seen = found(page, id);
            await page.evaluate((x) => {
              window.ctx.eggs.trigger(x).catch((e) => console.error(`[eggs] ${x}: ${e.message}`));
            }, id);
            r.seconds = await seen;
          } else {
            await open(id);
            r.seconds = await found(page, id);
          }
          if (a.shots) {
            await page.waitForTimeout(Number(a.after ?? 1.5) * 1000);
            await page.evaluate(() => window.ctx.debug?.close?.()); // its numbers do not belong in the picture
            await page.screenshot({ path: resolve(a.shots, `${id}.jpg`), type: 'jpeg', quality: 84 });
          }
          if (a.chain) {
            await page.evaluate(() => {
              window.ctx.ui.close?.();
              window.ctx.rig.home?.();
            });
            await page.waitForTimeout(3000);
          }
        } catch (e) {
          r.note = e.message.split('\n')[0];
          await page
            ?.context()
            .close()
            .catch(() => {});
          page = null;
        }
        if (logs.length) {
          r.note += ` ${[...new Set(logs)].slice(0, 3).join(' | ')}`;
          logs = [];
        }
        results.push(r);
        console.log(
          `${r.seconds == null ? 'NOT FOUND' : 'found    '} ${id.padEnd(20)} ${r.seconds == null ? '' : `after ${r.seconds.toFixed(1)} s`}  (${((Date.now() - t0) / 1000).toFixed(0)} s in all) ${r.note}`,
        );
      }
    } finally {
      await browser.close();
      free();
    }
  }),
);
const missing = results.filter((r) => r.seconds == null).map((r) => r.id);
console.log(
  `\n${results.length - missing.length} of ${results.length} secrets came at their flag${missing.length ? `; missing: ${missing.join(', ')}` : ''}`,
);
if (a.json) writeFileSync(resolve(a.json), JSON.stringify(results, null, 1));
process.exit(missing.length ? 1 : 0);
