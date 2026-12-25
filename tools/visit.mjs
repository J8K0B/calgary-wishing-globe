#!/usr/bin/env node
// Whole visits in a real browser, against the built globe and its own server: the definition of done, played out.
//
//   npm run build && node tools/visit.mjs                 every chapter
//   node tools/visit.mjs --only first,turn --shots .shots/visit --side 2
//
//   first    the frosted gate, a wish typed and carried to its peg, its row in wishes.csv, a hand edit, come true, taken down, erased
//   walk     the guided walk: how long do you have, the first stops by themselves, a hand on the globe, closed and taken up again, the wish, the music box, the charm
//   friend   somebody else opens the share link; nothing about wishes reaches them; a gift connects the two
//   turn     two visitors with the same wish: nothing before the changeover, the handover live, then the letter
//   late     a visitor who comes back after the changeover sees the handover once, and never again
//   letters  one wish matched in three ways: on the next visit three letters, one after the other, all kept under Threads
//   alone    no server behind the page: the same visit on the local store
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
async function serve({ data, changeover = '2027-01-01T00:00:00-05:00' } = {}) {
  const port = nextPort++,
    dir = data || mkdtempSync(join(tmpdir(), 'globe-visit-')),
    base = `http://localhost:${port}`;
  let log = '';
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, CHANGEOVER_AT: changeover, RATE_LIMIT_SCALE: '0' },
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
      timezoneId: 'America/New_York',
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
      for (const e of ['wish:saved', 'wish:hung', 'wish:true', 'wish:removed', 'changeover', 'changeover:done', 'letter'])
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
  async wish(text, about = '') {
    const { page } = this;
    await this.until(() => ctx.ui.has('wish'), 'the wish slip is there');
    await this.eval(() => {
      ctx.ui.open('wish');
    });
    await page.waitForSelector('.wish-text', { timeout: 30000 });
    await page.fill('.wish-text', text);
    await page.click('.slip button:has-text("Continue")');
    await page.waitForSelector('.wish-about input', { timeout: 30000 });
    this.promise = await page.locator('.wish-kept').innerText();
    if (about) await page.fill('.wish-about input', about);
    await page.click('.slip button:has-text("Write it on a plaque")');
  }
  /** Take the plaque and carry it to a peg of the middle bay, as a hand would. */
  async carry() {
    await this.until(() => ctx.systems.wish.phase === 'carry' && ctx.touch.get('ema:held'), 'the brush has finished');
    const at = (p) =>
      this.eval((q) => {
        const v = ctx.camera.position
            .clone()
            .set(...q)
            .project(ctx.camera),
          c = ctx.engine.canvas.getBoundingClientRect();
        return [c.left + ((v.x + 1) / 2) * c.width, c.top + ((1 - v.y) / 2) * c.height];
      }, p);
    await this.page.waitForTimeout(1500);
    const { mouse } = this.page,
      [x, y] = await at(await this.eval(() => [...ctx.touch.get('ema:held').at]));
    await mouse.move(x, y);
    await mouse.down();
    const pegs = await this.eval(() => {
      const h = ctx.stage.get('rack');
      return [
        [0, 0.62],
        [-0.145, 0.62],
        [0.145, 0.62],
        [0, 0.45],
      ].map(([px, py]) => {
        const p = h.world([px, py, 0.06]);
        return [p.x, p.y, p.z];
      });
    });
    let now = [x, y];
    for (const p of pegs) {
      const to = await at(p);
      for (let i = 1; i <= 12; i++) {
        await mouse.move(now[0] + ((to[0] - now[0]) * i) / 12, now[1] + ((to[1] - now[1]) * i) / 12);
        await this.page.waitForTimeout(60);
      }
      now = to;
      await this.page.waitForTimeout(900);
      if (await this.eval(() => !ctx.touch.get('ema:held') || ctx.systems.wish.phase === 'after')) break;
    }
    await mouse.up();
    await this.until(() => window.seen.some(([e]) => e === 'wish:hung'), 'the plaque hangs', null, 60000);
  }
}

// ---- the chapters --------------------------------------------------------------------------------------------------------------
const WISH = 'Peace, "quiet"\nand = one good year',
  cells = (csv) => csv.trim().split(/\r?\n(?=[^"]*(?:"[^"]*"[^"]*)*$)/).length - 1;
const CHAPTERS = {
  async first({ browser, ok, say }) {
    const s = await serve(),
      v = await Visitor.in(browser, 'first', say);
    try {
      await v.open(`${s.base}/`);
      await v.page.waitForSelector('.asked input', { timeout: 90000 });
      ok(
        'a new visitor meets a frosted globe and one question',
        /What.s your first name\?/.test(await v.text()) &&
          (await v.eval(() => !document.documentElement.classList.contains('lit') || ctx.glass.frost > 0.8)),
      );
      await v.shot('gate'); // the painted globe is frosted too
      await v.name('Aiko');
      ok('the frost melts', (await v.eval(() => ctx.glass.frost)) < 0.1);
      await v.shot('open');
      ok('the store is the server', (await v.eval(() => ctx.store.kind)) === 'api');
      ok(
        'visitors.csv holds a first name and hashes only',
        /Aiko/.test(s.read('visitors.csv')) && !/@|127\.0\.0\.1/.test(s.read('visitors.csv')),
      );
      ok('the corner counts down', /The year turns in/.test(await v.text()));
      await v.eval(() => {
        ctx.ui.open('year');
      });
      ok(
        'its note says when, and why to come back',
        /midnight.*New York.*Come back then to learn who shares your wish/.test(await v.text()),
      );
      await v.eval(() => {
        ctx.ui.close();
      });
      await v.wish(WISH);
      ok('before saving it says who can read a wish', /keeper can read it/.test(v.promise));
      await v.until(() => window.seen.some(([e]) => e === 'wish:saved'), 'the wish is saved');
      ok(
        'the wish is a row in wishes.csv',
        cells(s.read('wishes.csv')) === 1 && s.read('wishes.csv').includes('"Peace, ""quiet""\nand = one good year"'),
      );
      await v.shot('brush');
      await v.carry();
      ok('carried by hand to a peg', true);
      await v.until(() => ctx.systems.wish.phase === null, 'the bell, the daruma and the fox have had their say');
      await v.shot('hung');
      ok(
        'the fox tells once when to come back',
        (await v.eval(() => window.said)).some((t) => /year turns|midnight|come back/i.test(t)),
        (await v.eval(() => window.said)).join(' / ').slice(0, 300),
      );
      ok('one plaque of my own hangs', (await v.eval(() => ctx.ema.at(ctx.me.wishes[0].id))) !== null);
      // the keeper opens the file and hides it
      const before = s.read('wishes.csv');
      s.write('wishes.csv', before.replace(',active,', ',hidden,'));
      await v.page.waitForTimeout(1500);
      await v.eval(async () => {
        await ctx.ui.refresh();
      });
      ok(
        'hidden by hand in the file: gone from the rack',
        (await v.eval(() => ctx.me.wishes[0].status)) === 'hidden' && (await v.eval(() => ctx.ema.at(ctx.me.wishes[0].id))) === null,
      );
      s.write('wishes.csv', before);
      await v.page.waitForTimeout(1500);
      await v.eval(async () => {
        await ctx.ui.refresh();
      });
      ok('and back again', (await v.eval(() => ctx.ema.at(ctx.me.wishes[0].id))) !== null);
      await v.eval(() => {
        ctx.ui.open('wish', { view: 'plaques' });
      });
      await v.page.click('.slip button:has-text("It came true")');
      await v.until(() => ctx.me.wishes[0]?.status === 'came_true', 'it came true');
      ok('marked as come true, in the file as well', /,came_true,/.test(s.read('wishes.csv')));
      await v.until(() => ctx.systems.wish.phase === null, 'the gold has dried');
      await v.shot('true');
      await v.eval(() => {
        ctx.ui.open('wish', { view: 'plaques' });
      });
      await v.page.click('.slip button:has-text("Take it down")');
      await v.page.click('.slip button.warn');
      await v.until(() => ctx.me.wishes.length === 0, 'it is taken down');
      await v.page.waitForTimeout(400);
      ok('taken down: the row is gone', cells(s.read('wishes.csv')) === 0);
      await v.eval(async () => {
        await ctx.store.erase();
      });
      ok(
        'erased: nothing of the visitor is left in any file',
        !['visitors.csv', 'wishes.csv', 'sessions.csv', 'discoveries.csv', 'links.csv', 'matches.csv'].some(
          (f) => /Aiko/.test(s.read(f)) || cells(s.read(f) || 'x') > 0,
        ),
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
        await page.mouse.up();
      };
    try {
      await v.open(`${s.base}/`, { walk: false });
      await v.name('Lisa');
      await v.until(() => ctx.ui.panel === 'walk', 'the question how long one has');
      const asked = await v.text();
      ok(
        'after the name: how long do you have?',
        /How long do you have, Lisa\?.*Short 2 min 6 stamps Medium 5 min 16 stamps Full 10 min 38 stamps Turn off silent mode to hear sound\. Look around by myself/.test(
          asked,
        ),
        asked,
      );
      ok(
        'it says that a wish comes at the end, and why to come back',
        /Every walk ends with your wish for 2027\. Come back when/.test(asked),
      );
      await v.shot('question');
      await page.click('.walk-length[data-length="short"]');
      await v.until(() => ctx.eggs.has('diamond-fuji'), 'the first secret');
      ok('it plays a secret by itself, with its stamp and its story', /Diamond Fuji.*1 of 6/.test(await v.text()));
      await v.shot('stop');
      await at('bleating-snow', 'the next one comes by itself');
      await touch();
      ok('a hand on the globe stops it', !(await v.eval(() => ctx.walk.playing)) && /Back to the walk/.test(await v.text()));
      await v.eval(() => ctx.discover('tanuki'));
      await v.shot('roaming');
      await v.open(`${s.base}/`, { walk: false });
      await v.entered();
      await page.click('.walk-lead');
      ok('closed and opened again it goes on where it was', (await v.eval(() => ctx.walk.stop)) === 'bleating-snow');
      await v.until(() => ctx.eggs.has('bleating-snow'), 'a sheep gets up');
      await page.keyboard.press('ArrowRight');
      await at('ring-bell', 'the right arrow leads on');
      await page.keyboard.press('ArrowLeft');
      await at('bleating-snow', 'the left arrow leads back');
      await page.click('.walk-next');
      await at('ring-bell', 'and on again');
      await page.click('.walk-next');
      ok('what was found without the walk is not shown again', (await v.eval(() => ctx.walk.stop)) === 'globe-in-globe');
      ok('whoever hurries on has the stamp all the same', await v.eval(() => ctx.eggs.has('ring-bell')));
      await page.click('.walk-next');
      await v.until(() => ctx.ui.panel === 'walk', 'the end of the short walk');
      const more = await v.text();
      ok('then it offers the longer one', /spend 3 more minutes on the medium walk\? It has 10 more stamps/.test(more), more);
      ok('and tells of the stamps of the New Year', /4 more stamps can only be collected after the New Year/.test(more));
      await v.shot('longer');
      await page.click('.slip button:has-text("Make my wish now")');
      await v.wish('A quiet year');
      await v.carry();
      await at('music-box', 'the wish hangs, and the walk goes to the music box');
      ok(
        'it asks to come back in the New Year',
        /The music box.*Come back in the New Year for more\..* 4 more stamps are waiting for you\./.test(await v.text()),
      );
      await v.until(() => ctx.base.playing, 'the key has wound itself, and the music box plays');
      ok('the camera looks at the key', await v.eval(() => ctx.rig.plain(ctx.base.key.at, 0.95)));
      await v.shot('music');
      await page.keyboard.press(' ');
      const still = await v.eval(() => ctx.walk.playing && !!document.querySelector('.walk-hold[aria-label="Go on"]'));
      ok('the space bar makes it wait there', still);
      await touch();
      ok('a hand on the globe stops it there, too', !(await v.eval(() => ctx.walk.playing)) && /Back to the walk/.test(await v.text()));
      await v.open(`${s.base}/`, { walk: false });
      await v.entered();
      await page.click('.walk-lead');
      ok('closed and opened again it goes on at the music box', (await v.eval(() => ctx.walk.stop)) === 'music-box');
      await v.until(() => ctx.base.playing, 'the music box plays again');
      await v.until(() => ctx.ui.panel === 'walk', 'the walk says goodbye by itself');
      const bye = await v.text();
      ok(
        'goodbye, until the year turns',
        /See you next year, Lisa.*You have \d+ stamps of 42.*Come back when the year turns/.test(bye),
        bye,
      );
      ok(
        'the three words of the charm stand there, to be written down',
        /Write these three words down/.test(bye) &&
          (await v.eval(() => document.querySelector('.walk-slip .charm-code').textContent === ctx.store.session.charmCode)),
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
    const s = await serve(),
      secret = 'My secret wish about Zebulon';
    try {
      const aiko = await s.api('POST', '/visitors', { body: { firstName: 'Aiko', tz: 'America/New_York' } });
      await s.api('POST', '/wishes', { token: aiko.token, body: { text: secret, aboutName: 'Zebulon' } });
      const v = await Visitor.in(browser, 'friend', say);
      await v.open(`${s.base}/?g=${aiko.shareId}`);
      await v.entered();
      await v.page.waitForTimeout(1500);
      const t = await v.text();
      ok('the friend reads whose globe it is', /You.re looking into Aiko.s globe/.test(t));
      ok('and is invited to start one', /Start your own/.test(t));
      await v.shot('link');
      const all =
        (await v.page.content()) +
        JSON.stringify(await v.eval(() => ({ me: ctx.me ?? null, owner: ctx.owner }))) +
        (await (await fetch(`${s.base}/?g=${aiko.shareId}`)).text());
      ok(
        'no wish and no about-name anywhere in it',
        !/My secret|secret wish|Zebulon/i.test(all),
        all.match(/.{0,60}(My secret|secret wish|Zebulon).{0,60}/i)?.[0],
      );
      await v.cx.close();
      const b = await Visitor.in(browser, 'gift', say);
      await b.open(`${s.base}/?g=${aiko.shareId}&for=Ben`);
      await b.entered();
      await b.page.waitForTimeout(1500);
      ok(
        'a gift greets its friend',
        (await b.eval(() => window.asked)).some((x) => /Aiko shook this globe ?for you, Ben/.test(x)),
        (await b.eval(() => window.asked)).join(' / ').slice(0, 200),
      );
      await b.shot('gift');
      const me = await s.api('GET', '/me', { token: aiko.token });
      ok('Aiko has no notice, and Ben is not a visitor yet', me.notices.length === 0);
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
      const ben = await s.api('POST', '/visitors', { body: { firstName: 'Ben', tz: 'Europe/London' } });
      await s.api('POST', '/wishes', { token: ben.token, body: { text: 'I hope my mother recovers' } });
      await v.open(`${s.base}/`);
      await v.name('Aiko');
      const token = await v.eval(() => JSON.parse(localStorage.getItem('dome:session')).api.token);
      await s.api('POST', '/wishes', { token, body: { text: 'I hope my mother recovers!' } });
      await v.eval(async () => {
        await ctx.ui.refresh();
      });
      ok(
        'matched, but not a word before the changeover',
        /same/.test(s.read('matches.csv')) && (await s.api('GET', '/me', { token })).notices.length === 0 && Date.now() < at,
        `${Math.round((at - Date.now()) / 1000)} s to go`,
      );
      await v.until(() => window.seen.some(([e]) => e === 'changeover'), 'the handover begins');
      await v.shot('handover');
      await v.until(() => window.seen.some(([e]) => e === 'changeover:done'), 'the handover ends', null, LONG * 2);
      const [, live] = await v.eval(() => window.seen.find(([e]) => e === 'changeover'));
      ok('the handover plays live', live === true || live === 'true', JSON.stringify(await v.eval(() => window.seen)));
      await v.until(() => ctx.systems.messages.state === 'waiting', 'a letter waits under the rack');
      await v.shot('fox');
      ok('the letter came without reloading the page', true);
      await v.eval(() => {
        ctx.systems.messages.read();
      });
      await v.page.waitForSelector('.letter-slip p', { timeout: LONG });
      const words = (await v.page.locator('.letter-slip p').first().innerText()).replace(/[\u2066-\u2069]/g, '');
      ok(
        'it says who shares the wish, and what Ben wished',
        words === 'You and Ben share a wish: Ben wished “I hope my mother recovers”. Your shared wish will come true!',
        words,
      );
      await v.shot('letter');
      await v.page.waitForTimeout(800);
      const n = (await s.api('GET', '/me', { token })).notices;
      ok('opened, it is marked as seen', n.length === 1 && !!n[0].seenAt);
      const bens = (await s.api('GET', '/me', { token: ben.token })).notices;
      ok('Ben has one unseen notice that names Aiko', bens.length === 1 && bens[0].names[0] === 'Aiko' && !bens[0].seenAt);
      ok('no error in the console', v.logs.length === 0, v.logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async late({ browser, ok, say }) {
    let s = await serve(),
      v = await Visitor.in(browser, 'late', say);
    try {
      await v.open(`${s.base}/`);
      await v.name('Aiko');
      const { dir } = s;
      await s.stop();
      const past = new Date(Date.now() - 3600e3).toISOString(),
        port = s.port;
      nextPort = Math.max(nextPort, port + 20);
      const keep = nextPort;
      nextPort = port;
      s = await serve({ data: dir, changeover: past });
      nextPort = keep; // the same address, an hour after the turn
      await v.open(`${s.base}/`);
      await v.entered();
      await v.until(() => window.seen.some(([e]) => e === 'changeover'), 'the handover is told to the latecomer');
      const live = await v.eval(() => window.seen.find(([e]) => e === 'changeover')[1]);
      ok('the handover plays for a latecomer', live === false, String(live));
      await v.shot('handover');
      await v.until(() => window.seen.some(([e]) => e === 'changeover:done'), 'and ends', null, LONG * 2);
      await v.open(`${s.base}/`);
      await v.entered();
      await v.page.waitForTimeout(20000);
      ok('and never again', !(await v.eval(() => window.seen.some(([e]) => e === 'changeover'))));
      ok('the horse is only a painting now', (await v.eval(() => ctx.horse.present)) === false);
      ok('the tab gives a New Year greeting', /謹賀新年|New Year/i.test(await v.page.title()), await v.page.title());
      await v.shot('after');
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async letters({ browser, ok, say }) {
    const s = await serve({ changeover: new Date(Date.now() - 3600e3).toISOString() }),
      v = await Visitor.in(browser, 'letters', say),
      mine = 'I hope Ben and I stay good friends';
    const wish = (token, text, aboutName) => s.api('POST', '/wishes', { token, body: { text, aboutName } }),
      other = async (firstName, text, aboutName) =>
        wish((await s.api('POST', '/visitors', { body: { firstName, tz: 'America/New_York' } })).token, text, aboutName);
    try {
      await v.open(`${s.base}/`);
      await v.name('Aiko');
      await wish(await v.eval(() => JSON.parse(localStorage.getItem('dome:session')).api.token), mine, 'Ben');
      await other('Ben', 'To hear from Aiko', 'Aiko');
      await other('Chloe', mine);
      await other('Dev', 'More time for my friends');
      await v.until(() => window.seen.some(([e]) => e === 'changeover:done'), 'the handover ends', null, LONG * 2);
      ok('a match made during a visit waits for the next one', (await v.eval(() => ctx.systems.messages.state)) === null);
      await v.open(`${s.base}/`);
      await v.entered();
      const read = [];
      for (let i = 0; i < 3; i++) {
        await v.until(() => ctx.systems.messages.state === 'waiting', `letter ${i + 1} waits under the rack`);
        if (!i) await v.shot('fox');
        await v.eval(() => {
          ctx.systems.messages.read();
        });
        await v.page.waitForSelector('.letter-slip p', { timeout: LONG });
        read.push((await v.page.locator('.letter-slip p').first().innerText()).replace(/[\u2066-\u2069]/g, ''));
        await v.shot(`letter-${i + 1}`);
        await v.page.click('.letter-slip button:has-text("Fold it up")');
        await v.page.waitForSelector('.letter-slip', { state: 'detached', timeout: LONG });
      }
      ok(
        'three letters, the strongest match first; Chloe’s wish names Ben, so it is not quoted',
        read.join(' | ') ===
          'You and Ben share a wish: Ben wished “To hear from Aiko”. Your shared wish will come true! | You and Chloe share a wish. Your shared wish will come true! | You and Dev share a wish about friendship. Your shared wish will come true!',
        read.join(' | '),
      );
      await v.until(() => ctx.systems.messages.state === null, 'the fox takes its leave');
      const said = await v.eval(() => window.said);
      ok(
        'the fox says that there are more, then that there is one more',
        said.indexOf('There are more.') >= 0 && said.indexOf('There is one more.') > said.indexOf('There are more.'),
        said.join(' / '),
      );
      await v.eval(() => {
        ctx.ui.open('book', { page: 'threads' });
      });
      await v.page.waitForTimeout(2500);
      const t = (await v.text()).replace(/[\u2066-\u2069]/g, '');
      ok(
        'all three are kept under Threads',
        read.every((x) => t.includes(x)),
        t.slice(0, 400),
      );
      await v.shot('threads');
      ok('no error in the console', v.logs.length === 0, v.logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
      s.clean();
    }
  },

  async alone({ browser, ok, say }) {
    const s = await shelf(),
      v = await Visitor.in(browser, 'alone', say);
    try {
      await v.open(`${s.base}/`);
      await v.name('Ivan');
      ok('without a server the page keeps its own store', (await v.eval(() => ctx.store.kind)) === 'local');
      await v.wish('A quiet year');
      await v.until(() => window.seen.some(([e]) => e === 'wish:saved'), 'the wish is saved');
      await v.until(() => ctx.systems.wish.phase === 'carry', 'the brush has finished');
      await v.page.keyboard.press('Enter');
      await v.until(() => window.seen.some(([e]) => e === 'wish:hung'), 'the plaque hangs');
      ok('hung with the Enter key alone', true);
      await v.open(`${s.base}/`);
      await v.entered();
      ok('a returning visitor skips the gate', (await v.eval(() => ctx.owner.firstName)) === 'Ivan');
      ok(
        'and finds the plaque again',
        (await v.eval(() => ctx.me.wishes.length)) === 1 && (await v.eval(() => ctx.ema.at(ctx.me.wishes[0].id))) !== null,
      );
      ok('no error in the console', v.logs.filter((l) => !/404/.test(l)).length === 0, v.logs.slice(0, 4).join(' | '));
    } finally {
      await v.cx.close();
      await s.stop();
    }
  },

  async offline({ browser, ok, say }) {
    const s = await serve(),
      v = await Visitor.in(browser, 'offline', say);
    try {
      await v.open(`${s.base}/`);
      await v.name('Aiko');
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
      ok('no server, no network: the known visitor finds the globe', (await v.eval(() => ctx.owner.firstName)) === 'Aiko');
      await v.shot('known');
      await v.eval(() => localStorage.clear());
      await v.open(`${s.base}/`);
      await v.name('Ben');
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
      await v.name('Aiko');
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
