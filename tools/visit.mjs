#!/usr/bin/env node
// Whole visits in a real browser, against the built globe and its own server: the definition of done, played out.
//
//   npm run build && node tools/visit.mjs                 every chapter
//   node tools/visit.mjs --only first,turn --shots .shots/visit --side 2
//
//   first    the frosted door, a ballot and its row in ballots.csv, a change of mind, a hand edit in the file, everything deleted
//   walk     the guided walk: how long do you have, a hand on the globe, closed and taken up again, the ballot on the way, the music box, the hat check
//   friend   somebody else opens the share link, and hears nothing about the vote; a gift greets its friend
//   turn     midnight: nobody knows anything before it, then the hat goes round, the letter, and the winner says what belongs in the prize
//   late     a visitor who comes back after New Year sees midnight once, and never again; then the results
//   alone    no server behind the page: the same visit with the keyboard, on the local store
//   plain    a browser without WebGL 2, on a slow line: the printed page takes a ballot too, and tells whoever was drawn
//   behind   a device that shows another day: the server says that the vote is over, and so does the slip
//   offline  the server gone and the network off: the known visitor and a new one
//   wire     what the page loads: no picture, model, sound or video file, nothing from elsewhere, how many bytes
//
// Software rendering is slow, so the picture is small (--dpr 0.4) and the waits are long. Playwright is not a dependency of the globe:
// `npm i --no-save playwright && npx playwright install chromium` once, if it is missing.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { place } from './place.mjs';

const a = {};
for (let i = 2; i < process.argv.length; i++)
  if (process.argv[i].startsWith('--')) {
    const k = process.argv[i].slice(2);
    a[k] = process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] == null ? '1' : process.argv[++i];
  }
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  [w, h] = (a.size || '480x680').split('x').map(Number),
  LONG = Number(a.patience || 240) * 1000;
if (!existsSync(join(ROOT, 'dist/index.html'))) {
  console.error('dist/ is missing: run npm run build first.');
  process.exit(1);
}
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright is missing: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

// ---- a server of its own for every chapter ------------------------------------------------------------------------------
let nextPort = Number(a.port || 3110);
const servers = new Set();
// nobody is left behind
for (const sig of ['SIGINT', 'SIGTERM'])
  process.once(sig, () => {
    for (const c of servers) c.kill('SIGTERM');
    process.exit(1);
  });
async function serve({ data, changeover = '2027-01-01T00:00:00-06:00' } = {}) {
  const port = nextPort++,
    dir = data || mkdtempSync(join(tmpdir(), 'globe-visit-')),
    base = `http://localhost:${port}`;
  let log = '';
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, CHANGEOVER_AT: changeover, RATE_LIMIT_SCALE: '0', SPONSOR_NAME: 'A friend' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  servers.add(child);
  child.once('exit', () => servers.delete(child));
  child.stdout.on('data', (d) => {
    log += d;
  });
  child.stderr.on('data', (d) => {
    log += d;
  });
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) break;
    } catch {
      /* not yet */
    }
    if (i > 60) throw new Error(`the server does not start: ${log.slice(0, 300)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    base,
    port,
    dir,
    log: () => log,
    read: (f) => {
      try {
        return readFileSync(join(dir, f), 'utf8');
      } catch {
        return '';
      }
    },
    write: (f, t) => writeFileSync(join(dir, f), t),
    stop: () =>
      new Promise((r) => {
        if (child.exitCode !== null) return r();
        child.once('exit', r);
        child.kill('SIGTERM');
      }),
    clean: () => rmSync(dir, { recursive: true, force: true }),
    api: async (method, path, { token, body } = {}) => {
      const r = await fetch(`${base}/api${path}`, {
        method,
        headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      return r.status === 204 ? null : r.json();
    },
  };
}
/** dist/ on a host that knows nothing of an API. */
async function shelf() {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
  const s = createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname,
      f = join(ROOT, 'dist', p === '/' ? 'index.html' : p);
    if (p.startsWith('/api') || !f.startsWith(join(ROOT, 'dist')) || !existsSync(f)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
    res.end(readFileSync(f));
  });
  await new Promise((r) => s.listen(0, r));
  return {
    base: `http://localhost:${s.address().port}`,
    stop: () =>
      new Promise((r) => {
        s.closeAllConnections();
        s.close(r);
      }),
    clean() {},
  };
}

// ---- a visitor --------------------------------------------------------------------------------------------------------------
class Visitor {
  constructor(page, cx, tag, say) {
    Object.assign(this, { page, cx, tag, say, logs: [], wire: [], bytes: 0, n: 0 });
  }
  static async in(browser, tag, say, o = {}) {
    const cx = await browser.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: Number(a.dpr || (a.shots ? 1 : 0.4)),
      timezoneId: 'America/Edmonton',
      ...o,
    });
    // What the frosted gate says comes and goes before the globe opens: it is written down as it appears.
    await cx.addInitScript(() => {
      window.asked = [];
      setInterval(() => {
        const t = document.querySelector('.asked')?.textContent.replace(/\s+/g, ' ').trim();
        if (t && window.asked.at(-1) !== t) window.asked.push(t);
      }, 120);
    });
    const page = await cx.newPage(),
      v = new Visitor(page, cx, tag, say);
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels/.test(m.text())) v.logs.push(m.text().slice(0, 240));
    });
    page.on('pageerror', (e) => v.logs.push(`pageerror ${String(e).slice(0, 240)}`));
    page.on('response', (r) => v.wire.push({ url: r.url(), type: r.request().resourceType(), status: r.status() }));
    const cdp = await cx.newCDPSession(page);
    await cdp.send('Network.enable');
    cdp.on('Network.loadingFinished', (e) => {
      v.bytes += e.encodedDataLength;
    });
    return v;
  }
  /** walk: false if the globe should ask how long the visitor has. */
  async open(url, { walk = 'off' } = {}) {
    await this.page.goto(`${url}${url.includes('?') ? '&' : '?'}${walk ? `walk=${walk}&` : ''}debug=1&quality=low`, {
      waitUntil: 'load',
      timeout: 90000,
    });
    await this.until(() => !!window.ctx, 'the page has started');
    await this.page.evaluate(() => {
      window.said = [];
      ctx.bus.on('say', (s) => window.said.push(s.text));
      window.seen = [];
      for (const e of ['vote:saved', 'vote:shown', 'changeover', 'changeover:stroke', 'changeover:done', 'letter'])
        ctx.bus.on(e, (d) => window.seen.push([e, d?.live ?? d?.waiting ?? '']));
    });
  }
  until(f, what, arg, ms = LONG) {
    return this.page.waitForFunction(f, arg, { timeout: ms, polling: 300 }).catch((e) => {
      throw new Error(e.name === 'TimeoutError' ? `waited ${ms / 1000} s in vain: ${what}` : `${what}: ${e.message.split('\n')[0]}`);
    });
  }
  entered() {
    return this.until(() => window.ctx?.entered, 'the globe opens');
  }
  async name(n) {
    await this.page.waitForSelector('.asked input', { timeout: 90000 });
    await this.page.fill('.asked input', n);
    await this.page.press('.asked input', 'Enter');
    await this.entered();
  }
  eval(f, arg) {
    return this.page.evaluate(f, arg);
  }
  async shot(name) {
    if (!a.shots) return;
    const f = resolve(`${a.shots}-${this.tag}-${name}.png`);
    mkdirSync(dirname(f), { recursive: true });
    await this.page.screenshot({ path: f });
    this.say(`       ${f.replace(`${ROOT}/`, '')}`);
  }
  // titles are set in lines
  text() {
    return this.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  }
  /** Opens the ballot, takes a door and drops the ballot in, as somebody with a mouse would. */
  async vote(use, { why = '' } = {}) {
    const { page } = this,
      slip = page.locator('.slip:not(.leaving)');
    await this.until(() => ctx.ui.has('vote'), 'the ballot is there');
    if ((await this.eval(() => ctx.ui.panel)) !== 'vote')
      await this.eval(() => {
        ctx.ui.open('vote');
      });
    const change = slip.getByRole('button', { name: 'Change my vote' });
    await slip.locator('.doors').or(change).first().waitFor({ timeout: 60000 });
    if (await change.count()) await change.click();
    await slip.locator(`.door input[value=${use}]`).evaluate((e) => e.click());
    await slip.locator('.field.why textarea').fill(why);
    await this.shot(`ballot-${use}`);
    await this.eval(() => {
      window.seen = window.seen.filter(([e]) => !e.startsWith('vote:'));
    });
    await slip.locator('.vote-act .btn.red').click();
    await this.until(() => window.seen.some(([e]) => e === 'vote:saved'), 'the ballot is in the hat');
  }
  /** What stands under More, for whoever cannot point at things: the coyote is a button there as well. */
  async coyote() {
    await this.until(() => ctx.ui.panel || window.seen.some(([e, n]) => e === 'letter' && n > 0), 'there is post');
    for (let i = 0; i < 40 && !(await this.eval(() => ctx.ui.panel)); i++) {
      await this.eval(() => {
        const t = ctx.touch.get('coyote');
        if (t) ctx.touch.activate(t);
      });
      await this.page.waitForTimeout(3000);
    }
    await this.page.waitForSelector('.letter-slip h2', { timeout: LONG });
  }
  /** The sum that belongs to a prize, solved. */
  async sum() {
    const label = await this.page.locator('.claim-answer label').textContent(),
      [a, b, c, d] = label.match(/\d+/g).map(Number);
    return String(a * b + c - d);
  }
}

// ---- the chapters --------------------------------------------------------------------------------------------------------------
const rows = (csv) =>
    csv
      .trim()
      .split(/\r?\n(?=[^"]*(?:"[^"]*"[^"]*)*$)/)
      .slice(1)
      .filter(Boolean),
  VOTER = { firstName: 'Sam', tz: 'America/Edmonton' };
/** Asks again and again for a while. What it waited for is checked by whoever waited. */
async function meanwhile(f, seconds = 20) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end && !(await f());) await new Promise((r) => setTimeout(r, 400));
}
const CHAPTERS = {
  async first({ browser, ok, say }) {
    const s = await serve(),
      v = await Visitor.in(browser, 'first', say);
    try {
      await v.open(`${s.base}/`);
      await v.page.waitForSelector('.asked input', { timeout: 90000 });
      ok(
        'a new visitor meets a frosted globe and one question',
        /first name/i.test(await v.text()) &&
          (await v.eval(() => !document.documentElement.classList.contains('lit') || ctx.glass.frost > 0.8)),
      );
      await v.shot('gate'); // the painted globe is frosted too
      await v.name('Riley');
      ok('the frost melts', (await v.eval(() => ctx.glass.frost)) < 0.1);
      await v.shot('open');
      ok('the store is the server', (await v.eval(() => ctx.store.kind)) === 'api');
      ok(
        'visitors.csv holds a first name and hashes only',
        /Riley/.test(s.read('visitors.csv')) && !/@|127\.0\.0\.1/.test(s.read('visitors.csv')),
      );

      await v.vote('music', { why: 'My first "concert",\nof course' });
      const [row] = rows(s.read('ballots.csv'));
      ok('the ballot is a row in ballots.csv', /^1,.*,Riley,music,,.*,active,/s.test(row) && /My first ""concert""/.test(row), row);
      await v.until(() => window.seen.some(([e]) => e === 'vote:shown'), 'the Dome has shown what it could be');
      ok('one lamp burns on the rim', (await v.eval(() => ctx.dome.lamps)) === 1);
      ok('whoever votes has found a secret', await v.eval(() => ctx.eggs.has('second-life')));
      await v.shot('lamp');

      await v.vote('breakfast');
      const [now, ...more] = rows(s.read('ballots.csv'));
      ok('a change of mind keeps the number', /^1,/.test(now) && /,breakfast,/.test(now) && !more.length, now);

      const before = s.read('ballots.csv');
      s.write('ballots.csv', before.replace(',active,', ',void,'));
      await meanwhile(async () => (await s.api('GET', '/stats')).voterCount === 0);
      ok('a hand edit takes a ballot out of the hat', (await s.api('GET', '/stats')).voterCount === 0);
      s.write('ballots.csv', before);
      await meanwhile(async () => (await s.api('GET', '/stats')).voterCount === 1);
      ok('and puts it back', (await s.api('GET', '/stats')).voterCount === 1);

      await v.eval(() => {
        ctx.ui.open('settings');
      });
      await v.page.getByRole('button', { name: 'Delete everything about me' }).click();
      await v.page.getByRole('button', { name: 'Yes, delete everything' }).click();
      await v.page.waitForSelector('.asked input', { timeout: LONG });
      ok(
        'deleted: nothing is left but a hash',
        !['visitors.csv', 'ballots.csv', 'sessions.csv', 'discoveries.csv', 'links.csv'].some(
          (f) => /Riley/.test(s.read(f)) || rows(s.read(f) || 'x').length > 0,
        ) && rows(s.read('erased.csv')).length === 1,
      );
      ok('no error in the console', v.logs.length === 0, v.logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async walk({ browser, ok, say }) {
    const s = await serve(),
      v = await Visitor.in(browser, 'walk', say),
      { page } = v,
      at = (id, what) => v.until((q) => ctx.walk.stop === q, what, id),
      touch = async () => {
        await page.mouse.move(w * 0.5, h * 0.3);
        await page.mouse.down();
        await page.mouse.move(w * 0.5 + 40, h * 0.3 + 6, { steps: 3 }); // a drag and no tap, or whatever lies under it opens
        await page.mouse.up();
      };
    try {
      await v.open(`${s.base}/`, { walk: false });
      await v.name('Noor');
      await v.until(() => ctx.ui.panel === 'walk', 'the question how long one has');
      const asked = await v.text();
      ok(
        'after the name: how long do you have?',
        /How long do you have, Noor\?.*Short 2 min \d+ brands Medium 5 min \d+ brands Full 10 min \d+ brands/.test(asked),
        asked,
      );
      ok('it says that the ballot comes on the way', /on the way you get your ballot/.test(asked));
      await v.shot('question');
      await page.click('.walk-length[data-length="short"]');
      await v.until(() => ctx.eggs.has('white-hat'), 'the first secret');
      ok('it plays a secret by itself, with its brand and its story', /White-Hatted.*1 of \d/.test(await v.text()), await v.text());
      await v.shot('stop');
      await at('under-the-roof', 'the next one comes by itself');
      await touch();
      ok('a hand on the globe stops it', !(await v.eval(() => ctx.walk.playing)) && /Back to the walk/.test(await v.text()));
      await v.eval(() => ctx.discover('chinook'));
      await v.shot('roaming');
      const seen = await v.eval(() => ctx.eggs.has('under-the-roof')); // on a slow machine the brand may have come before the hand
      await v.open(`${s.base}/`, { walk: false });
      await v.entered();
      await page.click('.walk-lead');
      const stop = await v.eval(() => ctx.walk.stop);
      ok('closed and opened again it goes on where it was', stop === (seen ? 'vote' : 'under-the-roof'), stop);
      await v.until(() => ctx.eggs.has('under-the-roof'), 'the roof clears');

      await v.until(() => ctx.walk.stop === 'vote' && ctx.ui.panel === 'vote', 'the ballot opens by itself');
      await v.page.waitForTimeout(9000);
      ok('and the walk waits for it', (await v.eval(() => ctx.walk.stop)) === 'vote');
      await v.vote('songs', { why: 'For my aunt' });
      ok('the ballot is in the hat', rows(s.read('ballots.csv')).length === 1);
      await at('hidy-and-howdy', 'then the walk goes on');
      await page.keyboard.press('ArrowRight');
      await v.until(() => ctx.walk.stop !== 'hidy-and-howdy', 'the right arrow leads on');
      ok('what was found without the walk is not shown again', (await v.eval(() => ctx.walk.stop)) !== 'chinook');
      ok('whoever hurries on has the brand all the same', await v.eval(() => ctx.eggs.has('hidy-and-howdy')));
      await page.keyboard.press('ArrowLeft');
      await at('hidy-and-howdy', 'the left arrow leads back');
      for (let i = 0; i < 8 && (await v.eval(() => ctx.ui.panel)) !== 'walk'; i++) {
        await page.click('.walk-next[aria-label="On to the next stop"]').catch(() => {});
        await page.waitForTimeout(1200);
      }
      const more = await v.text();
      ok('then it offers the longer one', /That was the short walk.*The medium walk goes on from here\. \d+ more minutes/.test(more), more);
      await v.shot('longer');
      await page.click('.slip button:has-text("That is all for today")');
      await at('music-box', 'the walk goes to the music box');
      ok(
        'it asks to come back at New Year',
        /The music box.*Come back at New Year, when the hat goes round/.test(await v.text()),
        await v.text(),
      );
      await v.until(() => ctx.base.playing, 'the key has wound itself, and the music box plays');
      await v.shot('music');
      await v.until(() => ctx.ui.panel === 'walk', 'the walk says goodbye by itself');
      const bye = await v.text();
      ok('goodbye, until the year turns', /See you at New Year, Noor.*You have \d+ brands of 42.*Your lamp stays on/.test(bye), bye);
      ok(
        'the three words of the hat check stand there, to be written down',
        await v.eval(() => {
          const words = ctx.store.session.hatCheck.split(/[^a-z]+/i);
          return (
            words.length === 3 &&
            words.every((x) => document.querySelector('.walk-slip').textContent.toLowerCase().includes(x.toLowerCase()))
          );
        }),
        bye,
      );
      await v.shot('goodbye');
      await page.click('.slip button:has-text("Look around")');
      await v.until(() => ctx.clock.scrubHours === null, 'the sky goes back to the hour it is');
      ok('no error in the console', v.logs.length === 0, v.logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async friend({ browser, ok, say }) {
    const s = await serve();
    try {
      const riley = await s.api('POST', '/visitors', { body: { ...VOTER, firstName: 'Riley' } });
      await s.api('PUT', '/ballot', { token: riley.token, body: { use: 'own', idea: 'A zeppelin hangar', why: 'For Zebulon' } });
      const v = await Visitor.in(browser, 'friend', say);
      await v.open(`${s.base}/?g=${riley.shareId}`);
      await v.entered();
      await v.page.waitForTimeout(1500);
      const t = await v.text();
      ok('the friend reads whose globe it is', /You.re looking into Riley.s globe/.test(t), t);
      ok('and is invited to start one', /Start your own/i.test(t), t);
      await v.shot('link');
      const all =
        (await v.page.content()) +
        JSON.stringify(await v.eval(() => ({ me: ctx.me ?? null, owner: ctx.owner }))) +
        (await (await fetch(`${s.base}/?g=${riley.shareId}`)).text());
      ok('no idea and no reason anywhere in it', !/zeppelin|Zebulon/i.test(all), all.match(/.{0,60}(zeppelin|Zebulon).{0,60}/i)?.[0]);
      await v.cx.close();
      const b = await Visitor.in(browser, 'gift', say);
      await b.open(`${s.base}/?g=${riley.shareId}&for=Sam`);
      await b.entered();
      await b.page.waitForTimeout(1500);
      const asked = (await b.eval(() => window.asked)).join(' / ');
      ok('a gift greets its friend', /Riley shook this globe ?for you, Sam/.test(asked), asked.slice(0, 200));
      await b.shot('gift');
      ok('and Sam is not a visitor yet', rows(s.read('visitors.csv')).length === 1);
      await b.cx.close();
    } finally {
      await s.stop();
      s.clean();
    }
  },

  async turn({ browser, ok, say }) {
    const at = Date.now() + Number(a.lead || 150) * 1000,
      s = await serve({ changeover: new Date(at).toISOString() }),
      v = await Visitor.in(browser, 'turn', say);
    try {
      await v.open(`${s.base}/`);
      await v.name('Riley');
      await v.vote('music', { why: 'For the big nights' });
      const token = await v.eval(() => JSON.parse(localStorage.getItem('dome:session')).api.token),
        early = { ...(await s.api('GET', '/stats')), me: (await s.api('GET', '/me', { token })).outcome };
      ok(
        'not a word before midnight, not even to the voter',
        early.voterCount === 1 && !early.results && !early.winner && !early.me && Date.now() < at,
        `${Math.round((at - Date.now()) / 1000)} s to go`,
      );
      await v.until(() => window.seen.some(([e]) => e === 'changeover'), 'the last seconds begin');
      await v.until(() => window.seen.some(([e]) => e === 'changeover:stroke'), 'the year turns');
      await v.shot('midnight');
      await v.until(() => window.seen.some(([e]) => e === 'changeover:done'), 'and the show ends', null, LONG * 2);
      const [, live] = await v.eval(() => window.seen.find(([e]) => e === 'changeover'));
      ok('midnight plays live', live === true || live === 'true', JSON.stringify(await v.eval(() => window.seen)));
      ok('a name was drawn, and written down first', rows(s.read('draws.csv')).length === 1 && /drawn/.test(s.read('protocol.csv')));
      const stats = await s.api('GET', '/stats');
      ok('everybody can see the results now, and nobody the winner', !!stats.results && !stats.winner, JSON.stringify(stats));
      await v.coyote();
      await v.shot('letter');
      ok('the coyote brings the letter, without reloading the page', /It is yours\./.test(await v.text()), await v.text());

      if (!(await v.page.locator('form.claim').count())) await v.page.locator('.letter-slip .btn.red').first().click();
      await v.page.waitForSelector('form.claim', { timeout: 30000 });
      await v.page.locator('.claim-inside textarea').fill('A canoe');
      await v.page.locator('.claim-fullName input').fill('Riley Example');
      await v.page.locator('.claim-contact input').fill('riley@example.org');
      await v.page.locator('.claim-answer input').fill('1');
      await v.page.locator('form.claim button[type=submit]').click();
      await v.page.waitForTimeout(1500);
      ok('a wrong sum is not taken', !rows(s.read('claims.csv') || 'x').length);
      await v.page.locator('.claim-answer input').fill(await v.sum());
      await v.page.locator('form.claim button[type=submit]').click();
      await v.until(() => /We have it all/.test(document.querySelector('.letter-slip h2')?.textContent ?? ''), 'the answer has arrived');
      ok('what the winner has sent is in claims.csv', /A canoe/.test(s.read('claims.csv')));
      await v.shot('claimed');
      ok(
        'and nowhere else',
        !['visitors.csv', 'ballots.csv', 'draws.csv', 'protocol.csv'].some((f) => /Example|riley@/.test(s.read(f))) &&
          !/Example|riley@|canoe/i.test(JSON.stringify(await s.api('GET', '/stats'))),
      );
      ok('no error in the console', v.logs.filter((l) => !/status of 4\d\d/.test(l)).length === 0, v.logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async late({ browser, ok, say }) {
    const at = Date.now() + Number(a.lead || 150) * 600,
      s = await serve({ changeover: new Date(at).toISOString() }),
      v = await Visitor.in(browser, 'late', say);
    try {
      await v.open(`${s.base}/`);
      await v.name('Riley');
      const mine = await v.eval(() => JSON.parse(localStorage.getItem('dome:session')).api.token);
      await s.api('PUT', '/ballot', { token: mine, body: { use: 'dining' } });
      for (const use of ['music', 'music', 'breakfast'])
        await s.api('PUT', '/ballot', { token: (await s.api('POST', '/visitors', { body: VOTER })).token, body: { use } });
      ok('four ballots are in the hat in time', (await s.api('GET', '/stats')).voterCount === 4 && Date.now() < at);
      await v.page.goto('about:blank');
      await new Promise((r) => setTimeout(r, Math.max(0, at - Date.now()) + 125e3)); // for two minutes it still counts as live

      await v.open(`${s.base}/`);
      await v.entered();
      await v.until(() => window.seen.some(([e]) => e === 'changeover'), 'midnight is shown to the latecomer');
      const live = await v.eval(() => window.seen.find(([e]) => e === 'changeover')[1]);
      ok('midnight plays for a latecomer', live === false, String(live));
      await v.until(() => window.seen.some(([e]) => e === 'changeover:done'), 'and ends', null, LONG * 2);
      await v.coyote();
      const letter = await v.text();
      ok('there is a letter for everybody who voted', /It is yours\.|Thank you for your vote/.test(letter), letter);
      await v.shot('letter');
      await v.eval(() => {
        ctx.ui.open('results');
      });
      await v.until(() => ctx.ui.panel === 'results', 'the results');
      await v.page.waitForTimeout(3000);
      const t = await v.text();
      ok('the results name every choice, and nobody', /A home for music/.test(t) && !/Sam/.test(t), t);
      await v.shot('results');
      await v.open(`${s.base}/`);
      await v.entered();
      await v.page.waitForTimeout(20000);
      ok('and never again', !(await v.eval(() => window.seen.some(([e]) => e === 'changeover'))));
      ok('the tab gives a New Year greeting', /New Year/i.test(await v.page.title()), await v.page.title());
      await v.shot('after');
      ok('no error in the console', v.logs.length === 0, v.logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async alone({ browser, ok, say }) {
    const s = await shelf(),
      v = await Visitor.in(browser, 'alone', say),
      { keyboard } = v.page;
    try {
      await v.open(`${s.base}/`);
      await v.name('Alex');
      ok('without a server the page keeps its own store', (await v.eval(() => ctx.store.kind)) === 'local');
      await v.until(() => ctx.ui.has('vote'), 'the ballot is there');
      await v.eval(() => {
        ctx.ui.open('vote');
      });
      await v.page.waitForSelector('.doors', { timeout: 60000 });
      ok('it says that this ballot is not counted', /stays in your browser\. It is not counted/.test(await v.text()), await v.text());
      await v.page.locator('.vote-act .btn.red').focus();
      await keyboard.press('Enter');
      await keyboard.press('ArrowRight');
      await v.page.locator('.vote-act .btn.red').focus();
      await keyboard.press('Enter');
      await v.until(() => window.seen.some(([e]) => e === 'vote:saved'), 'the ballot is in the hat');
      ok('voted with the keyboard alone', (await v.eval(() => ctx.me.ballot?.use)) === 'spectacle', await v.eval(() => ctx.me.ballot?.use));
      await v.open(`${s.base}/`);
      await v.entered();
      ok('a returning visitor skips the door', (await v.eval(() => ctx.owner.firstName)) === 'Alex');
      ok('and finds the ballot again', (await v.eval(() => ctx.me.ballot?.number)) === 1);
      ok('no error in the console', v.logs.filter((l) => !/404/.test(l)).length === 0, v.logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
    }
  },

  async plain({ browser, ok, say }) {
    const at = Date.now() + 45000,
      s = await serve({ changeover: new Date(at).toISOString() }),
      v = await Visitor.in(browser, 'plain', say),
      drop = v.page.locator('.plain-vote button[type=submit]');
    try {
      await v.cx.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...o) {
          return kind.startsWith('webgl') ? null : get.call(this, kind, ...o);
        };
      });
      let asked = 0;
      await v.page.route('**/api/health', async (r) => {
        if (!asked++) await new Promise((done) => setTimeout(done, 4000)); // nobody waits that long at the door
        await r.continue().catch(() => {});
      });
      await v.page.goto(`${s.base}/`, { waitUntil: 'load', timeout: 90000 });
      await v.page.fill('#plain-name', 'Riley');
      await v.page.locator('input[name=use][value=own]').evaluate((e) => e.click());
      await drop.click();
      await v.until(() => document.querySelector('.plain-said')?.textContent, 'an idea without words is sent back');
      await v.page.fill('#plain-idea', 'A canoe pond');
      await drop.click();
      await v.until(() => document.querySelector('.plain-vote [role=status]'), 'the ballot is in the hat');
      ok('the ballot is in ballots.csv', /A canoe pond/.test(s.read('ballots.csv')) && Date.now() < at);
      ok(
        'and the hat check is there to keep, although the first try failed',
        (await v.page.locator('.check-words > span').count()) === 3,
        await v.text(),
      );
      await v.shot('ballot');
      await v.until(() => document.querySelector('.plain-count'), 'midnight finds the page open, and the count appears');
      ok('whoever was drawn hears it here too', /It is yours\./.test(await v.text()), await v.text());
      await v.shot('count');
      await v.page.click('text=Delete everything about me');
      await v.page.click('text=Yes, delete everything');
      await v.until(
        () => /has been deleted/.test(document.querySelector('.plain-vote [role=status]')?.textContent),
        'everything can be deleted here too',
      );
      ok('and then nobody of that name is in visitors.csv', !/Riley/.test(s.read('visitors.csv')), s.read('visitors.csv'));
      const logs = v.logs.filter((l) => !/status of 4\d\d|Error creating WebGL context/.test(l));
      ok('no other error in the console', logs.length === 0, logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async behind({ browser, ok, say }) {
    const s = await serve({ changeover: new Date(Date.now() - 864e5).toISOString() }),
      v = await Visitor.in(browser, 'behind', say);
    try {
      await v.cx.addInitScript(() => {
        const now = Date.now.bind(Date);
        Date.now = () => now() - 5 * 864e5;
      });
      await v.open(`${s.base}/`);
      await v.name('Riley');
      await v.until(() => ctx.ui.has('vote'), 'the ballot is there');
      await v.eval(() => {
        ctx.ui.open('vote');
      });
      const slip = v.page.locator('.slip:not(.leaving)');
      await slip.locator('.door input[value=music]').evaluate((e) => e.click());
      const answer = v.page.waitForResponse((r) => r.url().endsWith('/api/ballot'));
      await slip.locator('.vote-act .btn.red').click();
      ok('the server takes no ballot after the turn', (await answer).status() === 409 && !(await v.eval(() => ctx.clock.turned)));
      await v.until(() => document.querySelector('.slip:not(.leaving)')?.dataset.view === 'over', 'the slip says so', null, 30000);
      ok('and the slip says that the hat has gone round', /The hat has gone round/.test(await v.text()), await v.text());
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async offline({ browser, ok, say }) {
    const s = await serve(),
      v = await Visitor.in(browser, 'offline', say);
    try {
      await v.open(`${s.base}/`);
      await v.name('Riley');
      // waitForFunction does not wait for promises
      await v.eval(async () => {
        for (let i = 0; i < 300; i++) {
          if ((await navigator.serviceWorker.getRegistration())?.active && (await caches.keys()).length > 1) return;
          await new Promise((r) => setTimeout(r, 400));
        }
        throw new Error('the keeper of files is not at work');
      });

      await s.stop();
      await v.cx.setOffline(true);
      await v.open(`${s.base}/`);
      await v.entered();
      ok('no server, no network: the known visitor finds the globe', (await v.eval(() => ctx.owner.firstName)) === 'Riley');
      await v.shot('known');
      await v.eval(() => localStorage.clear());
      await v.open(`${s.base}/`);
      await v.name('Noor');
      ok('and a new one starts on the local store', (await v.eval(() => ctx.store.kind)) === 'local');
    } finally {
      await v.cx.setOffline(false);
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async wire({ browser, ok, say }) {
    const s = await serve(),
      v = await Visitor.in(browser, 'wire', say);
    try {
      await v.open(`${s.base}/`);
      await v.name('Riley');
      await v.page.mouse.click(w / 2, h / 2);
      await v.page.waitForTimeout(6000);
      const kb = Math.round(v.bytes / 1024),
        kinds = {};
      for (const r of v.wire) kinds[r.type] = (kinds[r.type] || 0) + 1;
      ok('under 3 MB in all', kb < 3072, `${kb} KB, ${JSON.stringify(kinds)}`);
      ok(
        'no picture, model, sound or video file',
        !v.wire.some((r) => ['image', 'media'].includes(r.type) && !/^(data|blob):/.test(r.url)) &&
          !v.wire.some((r) =>
            /\.(png|jpe?g|webp|avif|gif|hdr|exr|ktx2?|basis|gl[tb]f?|glb|gltf|obj|fbx|mp3|ogg|wav|m4a|mp4|webm)(\?|$)/i.test(r.url),
          ),
      );
      ok(
        'nothing from another host',
        v.wire.every((r) => r.url.startsWith(s.base) || /^(data|blob):/.test(r.url)),
      );
      ok(
        'nothing failed',
        v.wire.every((r) => r.status < 400),
        v.wire
          .filter((r) => r.status >= 400)
          .map((r) => `${r.status} ${r.url}`)
          .join(' '),
      );
      ok('no error in the console', v.logs.length === 0, v.logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },
};

const wanted = a.only ? a.only.split(',') : Object.keys(CHAPTERS),
  left = [...wanted];
let bad = 0,
  good = 0;
await Promise.all(
  Array.from({ length: Number(a.side || 1) }, async () => {
    for (let id; (id = left.shift());) {
      if (!CHAPTERS[id]) {
        console.error(`there is no chapter "${id}"`);
        bad++;
        continue;
      }
      const free = await place(),
        browser = await chromium.launch({ timeout: 600000 }),
        t0 = Date.now(),
        say = (t) => console.log(`${id.padEnd(8)}${t}`),
        ok = (what, yes, more = '') => {
          if (yes) good++;
          else bad++;
          say(`${yes ? '  ok  ' : 'FAILED'} ${what}${more && (!yes || /KB|s to go/.test(more)) ? `  (${more})` : ''}`);
        };
      try {
        await CHAPTERS[id]({ browser, ok, say });
      } catch (e) {
        bad++;
        say(
          `FAILED ${e.message.split('\n')[0]}  ${
            (e.stack || '')
              .match(/visit\.mjs:\d+/g)
              ?.slice(-2)
              .join(' < ') ?? ''
          }`,
        );
      } finally {
        await browser.close().catch(() => {});
        free();
      }
      say(`took ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
  }),
);
console.log(`\n${good} good, ${bad} bad`);
process.exit(bad ? 1 : 0);
