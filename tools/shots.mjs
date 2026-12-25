#!/usr/bin/env node
// The standard set of pictures: what a visitor meets, stage by stage, and the close-ups the brief asks about.
//
//   npm run shots                                  docs/shots/<name>-390x844.jpg and -1440x900.jpg
//   npm run shots -- --only gate,torii --size 390x844 --quality high --out .shots/set
//   npm run shots -- --dpr 2 --jpeg 80             twice as sharp, a little smaller on disk
//   npm run shots -- --list 1
//
// Two scenes show secrets. They are taken only when --only names them, so that the standard set gives nothing away.
//
// It starts a development server of its own, without the wish server, unless --base names a running one. Playwright is
// not a dependency of the globe: `npm i --no-save playwright && npx playwright install chromium` once, if it is missing.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { place } from './place.mjs';

const a = {};
for (let i = 2; i < process.argv.length; i++)
  if (process.argv[i].startsWith('--')) {
    const k = process.argv[i].slice(2);
    a[k] = process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] == null ? '1' : process.argv[++i];
  }
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  out = resolve(ROOT, a.out || 'docs/shots');
const sizes = (a.size || '390x844,1440x900').split(',').map((s) => s.split('x').map(Number));

// Times are New York's, and the browser believes it is there: the scene follows the visitor's own clock.
const EVE = '2026-12-31',
  near = (id, o = {}) => ({ fly: { id, ...o } });
const SCENES = [
  { name: 'gate', frost: true },
  { name: 'desk-morning', day: EVE, at: '09:10' },
  { name: 'desk-dusk', day: EVE, at: '16:40' },
  { name: 'desk-night', day: '2026-12-21', at: '20:30', wait: 8 },
  { name: 'diorama', day: EVE, at: '16:20', act: { fly: { at: [0, -1.2, 2], dist: 14, az: -0.16, el: 0.24 } } },
  { name: 'fuji', day: EVE, at: '09:30', act: { fly: { at: [0, -0.7, -1.5], dist: 11.5, az: -0.62, el: 0.16 } } },
  { name: 'lake', day: EVE, at: '09:30', act: near('sakasa-fuji') },
  { name: 'torii', day: EVE, at: '10:30', act: near('torii') },
  { name: 'rope', day: EVE, at: '10:30', act: near('torii', { dist: 3.1 }) },
  { name: 'shide', day: EVE, at: '10:30', act: near('shide-2') },
  { name: 'hall', day: EVE, at: '17:10', act: near('offering', { dist: 2.4 }) },
  { name: 'rack', day: EVE, at: '15:00', act: near('rack') },
  { name: 'stall', day: EVE, at: '15:00', act: near('stall') },
  { name: 'sheep', day: EVE, at: '11:00', act: near('sheep-akane') },
  { name: 'pagoda', day: EVE, at: '17:00', act: near('pagoda') },
  { name: 'plaque', day: EVE, at: '16:40', act: near('plaque') },
  { name: 'wish', day: EVE, at: '16:40', act: { open: 'wish' }, wait: 7 },
  { name: 'card', day: EVE, at: '16:40', act: { open: 'share' }, wait: 8 },
  { name: 'summit', day: EVE, at: '09:30', act: { egg: 'summit-shrine' }, secret: true },
  { name: 'mark', day: EVE, at: '16:40', act: { egg: 'makers-mark' }, secret: true },
  // last, because the blizzard and who comes with it stay in the air for a while
  { name: 'shake', day: EVE, at: '14:00', act: { shake: 1 }, wait: 2.5 },
  { name: 'book', day: EVE, at: '16:40', act: { open: 'book' }, wait: 9 },
];
if (a.list) {
  console.log(SCENES.map((s) => s.name).join('\n'));
  process.exit(0);
}
const wanted = a.only ? a.only.split(',') : null,
  scenes = SCENES.filter((s) => (wanted ? wanted.includes(s.name) : !s.secret));

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright is missing: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

let server = null,
  base = a.base;
if (!base) {
  process.env.NO_API = '1';
  const { createServer } = await import('vite');
  server = await createServer({ root: ROOT, server: { port: 0, hmr: false }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0].replace(/\/$/, '');
}
mkdirSync(out, { recursive: true });
let failed = 0;
// Scenes of the same moment share a page, so that the countdown in the corner fits the light. `--fresh 1` opens a page for each.
const groups = new Map();
for (const size of sizes)
  for (const s of scenes) {
    const key = s.frost || a.fresh ? `${s.name} ${size}` : `${s.day} ${s.at} ${size}`;
    groups.set(key, [...(groups.get(key) || []), [s, size]]);
  }
const jobs = [...groups.values()],
  hour = (t) => {
    const [h, m] = t.split(':').map(Number);
    return h + m / 60;
  };
// Spoilers belong in SECRETS.md alone, so what would give a secret away keeps out of the standard set.
const discreet = (page) =>
  page.evaluate(() => {
    const { scene, stage } = window.ctx,
      shy = stage.get('paper-lanterns')?.api?.ghost;
    if (shy) Object.defineProperty(shy, 'bold', { get: () => 0, set() {}, configurable: true });
    for (const name of ['tengu-mask', 'tengu-geta']) scene.getObjectByName(name)?.traverse((o) => o.layers.disableAll());
  });
await Promise.all(
  Array.from({ length: Math.min(jobs.length, Number(a.side || 2)) }, async () => {
    for (let job; (job = jobs.shift());) {
      const [w, h] = job[0][1],
        free = await place(),
        browser = await chromium.launch(),
        logs = [];
      let t0 = Date.now(),
        page = null;
      for (const [s] of job)
        try {
          if (!page) {
            const cx = await browser.newContext({
              viewport: { width: w, height: h },
              deviceScaleFactor: Number(a.dpr || 1),
              timezoneId: 'America/New_York',
              hasTouch: w < 600,
              isMobile: w < 600,
            });
            page = await cx.newPage();
            page.on('console', (m) => {
              if (m.type() === 'error') logs.push(m.text().slice(0, 300));
            });
            page.on('pageerror', (e) => logs.push(String(e).slice(0, 300)));
            // debug=1: the built page shows its inner state (window.ctx) only then
            await page.goto(
              `${base}/?${s.frost ? '' : `guest=Aiko&time=${s.day}T${s.at}:00-05:00&`}walk=off&debug=1&quality=${a.quality || 'high'}`,
              {
                waitUntil: 'load',
                timeout: 90000,
              },
            );
            if (s.frost) {
              await page.waitForSelector('input', { timeout: 60000 });
              await page.waitForFunction(() => window.ctx && !window.ctx.engine.curtain, null, { timeout: 180000 });
              await page.waitForTimeout(3000);
            }
            // the real globe, not the painted one that stands in for it
            else
              await page.waitForFunction(() => window.ctx?.entered && window.ctx.glass.frost < 0.02 && !window.ctx.engine.curtain, null, {
                timeout: 180000,
              });
          } else
            await page.evaluate(async (t) => {
              // everything back in its place before the next picture
              const { ctx } = window,
                until = async (f, ms) => {
                  const end = performance.now() + ms;
                  while (!f() && performance.now() < end) await new Promise((r) => setTimeout(r, 200));
                };
              await until(() => !ctx.ceremony.busy, 60000);
              ctx.ui.close();
              ctx.ui.quiet?.();
              ctx.clock.scrubHours = t;
              ctx.sky.refresh?.();
              ctx.quality.s.scale = 0.4; // underway nobody looks: a slow renderer arrives sooner with fewer pixels
              ctx.engine.resize(true);
              await ctx.rig.home?.({ seconds: 0.5 });
              await until(() => !ctx.rig.busy && (ctx.shaker.energy || 0) < 0.05, 30000);
            }, hour(s.at));
          const shown = s.frost || s.secret;
          if (!shown) await discreet(page);
          if (s.act)
            await page.evaluate(async ({ fly, egg, open, shake }) => {
              const { ctx } = window;
              if (fly) {
                const t = fly.id && ctx.touch.get(fly.id);
                if (fly.id && !t) throw new Error(`nothing here is called "${fly.id}"`);
                const { id, ...o } = fly;
                void id;
                await (t && !Object.keys(o).length && ctx.rig.focusOn
                  ? ctx.rig.focusOn(t)
                  : ctx.rig.flyTo({ ...(t ? { at: t.at, az: t.az, el: t.el } : {}), ...o }));
              }
              if (egg) await ctx.eggs.trigger(egg);
              if (open) ctx.ui.open(open);
              if (shake) ctx.shake(shake, { how: 'button' });
            }, s.act);
          await page.waitForTimeout((s.wait ?? 3.5) * 1000);
          if (!shown) await discreet(page); // finer details of a thing arrive with the camera
          // a slow renderer shows a picture some frames late
          if (!s.frost)
            await page.evaluate(
              async (frames) => {
                const { engine: e, quality } = window.ctx;
                quality.s.scale = 1;
                e.resize(true);
                const from = e.frame,
                  end = performance.now() + 120000;
                while (e.frame < from + frames && performance.now() < end) await new Promise((r) => setTimeout(r, 100));
              },
              s.act?.shake ? 2 : 6,
            );
          await page.evaluate(() => {
            window.ctx.debug?.close?.(); // its numbers do not belong in the picture, nor does what the globe says in passing
            for (const line of document.querySelectorAll('.say .line')) line.hidden = true;
          });
          const file = `${out}/${s.name}-${w}x${h}.jpg`;
          await page.screenshot({ path: file, type: 'jpeg', quality: Number(a.jpeg || 86) });
          console.log(`${file.replace(`${ROOT}/`, '')}  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
          t0 = Date.now();
        } catch (e) {
          failed++;
          console.error(`${s.name} ${w}x${h}: ${e.message.split('\n')[0]}`);
        }
      if (logs.length) console.error(`${job.map(([s]) => s.name).join(', ')}: ${[...new Set(logs)].slice(0, 4).join(' | ')}`);
      await browser.close().catch(() => {});
      free();
    }
  }),
);
await server?.close();
process.exit(failed ? 1 : 0);
