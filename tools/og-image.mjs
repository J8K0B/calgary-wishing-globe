#!/usr/bin/env node
// The picture messengers show beside a link: the real globe at dusk, 1200 x 630, written to public/og.jpg (under 250 KB).
// Only crawlers ever load it. Run it again when the globe has changed:
//
//   npm run og                                  uses the development server on port 5210, or starts one of its own
//   node tools/og-image.mjs --hour 16.9 --out public/og.jpg [--base http://localhost:5210] [--time 2026-12-31] [--name Everyone] [--weather calm]
//   several hours with commas give one picture each: og-16.6.jpg, og-16.8.jpg ...
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { place } from './place.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  W = 1200,
  H = 630,
  LIMIT = 250000;

export async function render(
  browser,
  base,
  { hour = '16.9', time = '2026-12-31', name = 'Everyone', weather = 'calm', wait = 12, near = 0.93, out = 'public/og.jpg' } = {},
) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, timezoneId: 'America/Edmonton' }),
    hours = String(hour).split(',').map(Number);
  page.on('pageerror', (e) => console.error(e.message));
  // "Everyone’s Saddledome · 2027" on the buckle: a link to a friend's globe carries the friend's name in its title, and the picture must not contradict it
  await page.goto(`${base}/?guest=${encodeURIComponent(name)}&walk=off&demo=1&time=${time}T16:00:00&quality=high&weather=${weather}`, {
    timeout: 120000,
  });
  await page.waitForFunction(() => window.ctx?.entered, null, { timeout: 240000, polling: 500 });
  await page.waitForTimeout(Number(wait) * 1000); // the finest details arrive last
  for (const at of hours) {
    const { data, bytes, q } = await page.evaluate(
      async ({ W, H, LIMIT, at, near }) => {
        const { ctx } = window,
          { Studio } = await import('/src/share/studio.js');
        ctx.clock.scrubHours = at;
        const s = new Studio(ctx, W, H);
        try {
          for (let i = 0; i < 90; i++) {
            if (i % 30 === 0) s.stand({ view: 'globe', near });
            s.pass(1 / 15);
          }
          s.stand({ view: 'globe', near });
          const cv = s.still(1.5);
          for (let q = 0.92; ; q -= 0.04) {
            const b = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', q));
            if (b.size < LIMIT || q < 0.4) {
              const r = new FileReader();
              await new Promise((ok) => {
                r.onload = ok;
                r.readAsDataURL(b);
              });
              return { data: r.result.split(',')[1], bytes: b.size, q };
            }
          }
        } finally {
          s.close();
        }
      },
      { W, H, LIMIT, at, near: Number(near) },
    );
    const file = resolve(root, hours.length > 1 ? out.replace(/(\.\w+)$/, `-${at}$1`) : out);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`wrote ${file}  ${W} x ${H}, ${(bytes / 1000).toFixed(0)} KB, quality ${q.toFixed(2)}`);
  }
  await page.close();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let chromium;
  try {
    ({ chromium } = createRequire(import.meta.url)('playwright'));
  } catch {
    console.error('Playwright is missing: npm i --no-save playwright && npx playwright install chromium');
    process.exit(1);
  }
  const a = {};
  for (let i = 2; i < process.argv.length; i++)
    if (process.argv[i].startsWith('--'))
      a[process.argv[i].slice(2)] = process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] == null ? '1' : process.argv[++i];
  let base = a.base || 'http://localhost:5210',
    server = null;
  if (
    !(await fetch(`${base}/src/share/studio.js`).then(
      (r) => r.ok,
      () => false,
    ))
  ) {
    if (a.base) throw new Error(`${base} does not answer, or is not the development server.`);
    const { createServer } = await import('vite');
    server = await createServer({ root, server: { port: 5390, hmr: false, watch: null }, logLevel: 'error' });
    await server.listen();
    base = `http://localhost:${server.config.server.port}`;
  }
  const free = await place(),
    browser = await chromium.launch();
  try {
    await render(browser, base, a);
  } finally {
    await browser.close();
    free();
    await server?.close();
  }
}
