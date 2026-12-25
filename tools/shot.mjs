#!/usr/bin/env node
// Look at your work. Renders one or more views of the harness into one contact sheet.
//
//   node tools/shot.mjs --pieces torii --views "az=0 el=8 d=3.4 t=gate dy=1; az=35 el=12 d=.9 t=gate dy=1.4" --hour 14 --out .shots/torii.png
//
//   --pieces a,b | all     --systems sky,ground,fuji | all (default sky,ground,fuji)
//   --views  semicolon-separated; each has az el (degrees) d (distance) t (anchor name, piece id or x/y/z) dx dy dz fov hour cover focus ap
//            rel=1 (az relative to the anchor's heading)   run=2 (let 2 seconds pass before this picture)
//   --hour 14   --cover .8   --cell 640x480   --cols 3   --quality high|medium|low   --frames 3 (per view)   --eval "js run after ready, ctx in scope"
//   --query "extra=1&time=..."   --out file.png (or .jpg)   --base http://localhost:5210
// Prints triangle counts per piece and per detail, console errors, and frame stats.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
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
const out = resolve(a.out || '.shots/shot.png');
mkdirSync(dirname(out), { recursive: true });
const [cw, ch] = (a.cell || '640x480').split('x').map(Number);
const views = (a.views || 'az=20 el=14 d=5')
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => {
    const o = {};
    for (const kv of s.split(/\s+/)) {
      const [k, v] = kv.split('=');
      o[k] = k === 't' ? (v.includes('/') ? v.split('/').map(Number) : v) : Number(v);
    }
    o.label = s;
    return o;
  });
const base = a.base || process.env.HARNESS || 'http://localhost:5210';
const qs = new URLSearchParams({
  still: '1',
  quality: a.quality || 'high',
  ...(a.pieces ? { pieces: a.pieces } : {}),
  ...(a.systems ? { systems: a.systems } : {}),
  ...(a.hour ? { hour: a.hour } : {}),
  ...(a.cover ? { cover: a.cover } : {}),
});
const url = `${base}/harness.html?${qs}${a.query ? '&' + a.query : ''}`;

const free = await place(); // only a few software-rendered browsers at once on this machine
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: cw, height: ch }, deviceScaleFactor: Number(a.dpr || 1) });
  await page.addInitScript(() =>
    new MutationObserver(() => document.querySelector('vite-error-overlay')?.remove()).observe(document, {
      childList: true,
      subtree: true,
    }),
  ); // a file somebody is just writing must not cover the picture
  const logs = [];
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text())) logs.push(`${m.type()}: ${m.text().slice(0, 900)}`);
  });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  const loaded = Date.now() - t0;
  // a page that broke while it was loading will never be ready: say so at once instead of waiting
  for (let i = 0; i < 1200 && !(await page.evaluate(() => !!window.harness?.ready)); i++) {
    if (logs.some((l) => l.startsWith('pageerror'))) break;
    await page.waitForTimeout(50);
  }
  const info = await page
    .evaluate(() =>
      Promise.race([window.harness.ready, new Promise((_, r) => setTimeout(() => r(new Error('harness not ready in 150 s')), 150000))]),
    )
    .catch((e) => ({ error: e.message }));
  if (info.error) logs.push(`harness: ${info.error}`);
  if (a.eval)
    await page
      .evaluate(async (js) => {
        const ctx = window.ctx;
        await eval(`(async () => { ${js} })()`);
      }, a.eval)
      .catch((e) => logs.push(`eval: ${e.message}`));
  const cols = Number(a.cols || Math.min(3, views.length));
  const data = info.error
    ? null
    : await page.evaluate(
        async ({ views, cols, cw, ch, n, jpg }) => {
          const src = document.getElementById('c'),
            W = src.width,
            H = src.height,
            sheet = document.createElement('canvas');
          sheet.width = W * cols;
          sheet.height = H * Math.ceil(views.length / cols);
          const c = sheet.getContext('2d');
          const stats = [];
          for (let i = 0; i < views.length; i++) {
            // Every waiting sign is painted first: a picture takes fewer frames than they would need.
            const t = performance.now(),
              { ink } = window.ctx;
            window.harness.view(views[i]);
            while (ink.fontsReady && ink.dirty.size) ink.flush(40);
            window.harness.frames(n);
            const x = (i % cols) * W,
              y = Math.floor(i / cols) * H;
            c.drawImage(src, x, y);
            c.font = '12px monospace';
            c.fillStyle = 'rgba(0,0,0,.55)';
            c.fillRect(x, y + H - 18, c.measureText(views[i].label).width + 12, 18);
            c.fillStyle = '#fff';
            c.fillText(views[i].label, x + 6, y + H - 5);
            const s = window.ctx.engine.stats;
            stats.push(`${views[i].label}: ${s.calls} calls, ${s.triangles} tris, ${Math.round(performance.now() - t)} ms`);
          }
          return { png: sheet.toDataURL(jpg ? 'image/jpeg' : 'image/png', 0.9), stats };
        },
        { views, cols, cw, ch, n: Number(a.frames || 3), jpg: /\.jpe?g$/.test(out) },
      );
  if (data) writeFileSync(out, Buffer.from(data.png.split(',')[1], 'base64'));
  if (info.pieces?.length) console.log('triangles [detail 0, 1, 2]:', info.pieces.map((p) => `${p.id} ${p.tris.join('/')}`).join('  '));
  if (info.rigs?.length) console.log('creatures [detail 0, 1, 2]:', info.rigs.map((p) => `${p.id} ${p.tris.join('/')}`).join('  '));
  if (info.failed?.length) console.log('FAILED TO BUILD:', info.failed.join(', '));
  if (data) console.log(data.stats.join('\n'));
  if (logs.length) console.log('--- console\n' + [...new Set(logs)].slice(0, 14).join('\n'));
  console.log(
    data
      ? `wrote ${out} (${((Date.now() - t0) / 1000).toFixed(1)} s${info.times ? `: page ${loaded}, modules ${info.times[0]}, world ${info.times[1]}, fonts ${info.times[2]}, first frames ${info.times[3]} ms` : ''})`
      : 'no image written',
  );
} finally {
  await browser.close();
  free();
}
