#!/usr/bin/env node
// What does a frame cost, does anything leak, and does the picture survive a lost graphics context?
//
//   node tools/perf.mjs                        everything, at 390x844 with quality=medium
//   node tools/perf.mjs --only counts,growth   counts | growth | loss | pause
//                                              and only when asked for: start | frame | programs | heavy
//
//   --views desk,chutes,sets (counts: some of them; sets: with everything the Dome can be, one after the other)   --views 'desk,in dining' (loss)
//   --size 390x844   --quality medium   --rounds 4 (growth)   --time 2026-12-31T20:00:00   --base http://localhost:5210   --out .shots/perf
//   --secrets tower-flame,chinook (growth: these come in every round too)   --runs 2 (start: the first with an empty cache)
// Exit code 1 if a view needs more than 150 calls or 500k triangles over all passes, if memory grows, or if the picture does not come back.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { place } from './place.mjs';
import * as parts from './perf-parts.mjs';
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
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
const size = (a.size || '390x844').split('x').map(Number),
  quality = a.quality || 'medium',
  out = resolve(a.out || '.shots/perf'),
  only = a.only?.split(','),
  want = (k) => !only || only.includes(k),
  base = a.base || process.env.HARNESS || 'http://localhost:5210';
mkdirSync(dirname(out), { recursive: true });

const free = await place();
let failed = 0; // only a few software-rendered browsers at once on this machine
const browser = await chromium.launch({ args: ['--js-flags=--expose-gc', '--enable-precise-memory-info'] }),
  bad = (ok) => {
    if (!ok) failed++;
    return ok ? '' : '  <-- too much';
  };
try {
  if (only?.includes('start')) await parts.start(browser, base, { size, quality, runs: Number(a.runs || 2) });
  if (!(only?.length === 1 && only[0] === 'start')) {
    const { page, logs } = await parts.open(browser, base, { size, quality, time: a.time });
    if (only?.includes('programs')) await parts.programs(page);
    if (only?.includes('frame')) await parts.frame(page);
    if (only?.includes('heavy')) await parts.heavy(page);
    if (want('counts')) await parts.counts(page, { title: `${size.join('x')}, quality=${quality}. `, views: a.views?.split(','), bad });
    if (want('growth'))
      await parts.growth(page, { rounds: Number(a.rounds || 4), tier: quality, secrets: a.secrets?.split(',') || [], bad });
    if (want('loss')) await parts.loss(page, { out, views: a.views?.split(','), bad });
    if (want('pause')) await parts.pause(page, { bad });
    if (logs.length) console.log('--- console\n' + [...new Set(logs)].slice(0, 12).join('\n'));
  }
} catch (e) {
  console.error(e.message);
  failed++;
} finally {
  await browser.close();
  free();
}
process.exit(failed ? 1 : 0);
