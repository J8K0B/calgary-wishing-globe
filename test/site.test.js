// What the server gives a browser beside the API: the page, the previews of its links, the page /draw, and the files of the build.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { createApp } from '../server/app.js';
import { fillPage } from '../server/page.js';
import { Site } from '../server/site.js';
import { CHANGEOVER, HOUR, folder, makeClock, rawRequest } from './helpers.js';

const PAGE = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/** A built page of a few small files, served as npm start would. */
async function serve(t, { build = true, ...options } = {}) {
  const root = folder(t),
    dist = join(root, 'dist'),
    clock = makeClock();
  writeFileSync(join(root, 'secret.txt'), 'secret');
  const put = () => {
    mkdirSync(join(dist, 'assets'), { recursive: true });
    for (const [name, data] of Object.entries({
      'index.html': PAGE,
      'og.jpg': 'picture',
      'app.webmanifest': '{}',
      '.env': 'KEY=1',
      'assets/index-BkPuoY6n.js': 'const snow = 1;\n'.repeat(400),
      'assets/index-DeIyygwp.css': 'a{color:red}'.repeat(200),
      'assets/sancreek-latin-400-normal-BAalJtBv.woff2': 'font',
      'assets/zilla-slab-latin-ext-600-normal-C0ffee12.woff2': 'letters for other languages',
    }))
      writeFileSync(join(dist, name), data);
  };
  if (build) put();
  const app = createApp({
      dataDir: join(root, 'data'),
      changeoverAt: CHANGEOVER,
      now: () => clock.now(),
      warn: () => {},
      hatCost: 256,
      ...options,
    }),
    site = new Site({ root: dist, app });
  await site.look();
  const server = createServer((req, res) => site.handle(req, res));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(async () => {
    server.close();
    server.closeAllConnections();
    await app.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return { app, clock, site, put, base, get: (path, headers = {}, method = 'GET') => rawRequest(base + path, { headers, method }) };
}
const vote = async (g, firstName, ballot) => {
  const v = await g.app.store.register({ firstName });
  await g.app.store.run((l) => l.cast(v.visitorId, ballot));
  return v;
};

test('the page: never stored, with a strict policy and nothing inline', async (t) => {
  const g = await serve(t),
    r = await g.get('/'),
    h = r.headers;
  assert.equal(r.status, 200);
  assert.equal(h['cache-control'], 'no-cache');
  assert.equal(h['content-type'], 'text/html; charset=utf-8');
  const policy = Object.fromEntries(
    h['content-security-policy'].split('; ').map((p) => [p.split(' ')[0], p.split(' ').slice(1).join(' ')]),
  );
  assert.deepEqual(policy, {
    'default-src': "'none'",
    'script-src': "'self'",
    'style-src': "'self'",
    'font-src': "'self'",
    'connect-src': "'self'",
    'worker-src': "'self'",
    'manifest-src': "'self'",
    'img-src': "'self' blob: data:",
    'media-src': "'self' blob:",
    'base-uri': "'none'",
    'form-action': "'none'",
    'frame-ancestors': "'none'",
  });
  assert.equal(h['x-content-type-options'], 'nosniff');
  assert.equal(h['referrer-policy'], 'no-referrer');
  assert.equal(h['cross-origin-opener-policy'], 'same-origin');
  assert.equal(h['cross-origin-resource-policy'], 'same-origin');
  assert.equal(h['cross-origin-embedder-policy'], 'require-corp');
  assert.match(h['permissions-policy'], /accelerometer=\(self\), gyroscope=\(self\), camera=\(\), microphone=\(\), geolocation=\(\)/);
  assert.equal(h['permissions-policy'].match(/\(self\)/g).length, 2);
  assert.doesNotMatch(
    r.text,
    /<script(?![^>]*\bsrc=)|<style|\sstyle=|\son\w+=|https?:\/\/(?!127\.0\.0\.1|988\.ca|www\.w3\.org\/2000\/svg)/i,
    'nothing inline, nothing from elsewhere: the one name in the icon is that of its language',
  );
});

test('over plain http at home the page leaves out the one header a browser would only complain about', async (t) => {
  const g = await serve(t),
    opener = async (headers) => (await g.get('/', headers)).headers['cross-origin-opener-policy'];
  assert.equal(await opener({ host: '192.168.1.20:3000' }), undefined);
  assert.equal(await opener({ host: 'localhost:3000' }), 'same-origin');
  assert.equal(await opener({ host: 'globe.example', 'x-forwarded-proto': 'https' }), 'same-origin');
});

test('the page learns from the server when the vote closes, and the helpline', async (t) => {
  const g = await serve(t, { changeoverAt: '2027-06-01T12:00:00-06:00', helplineUrl: 'https://help.example/?a=1&b="2"' }),
    { text } = await g.get('/');
  assert.match(text, /<meta name="changeover" content="2027-06-01T18:00:00.000Z">/);
  assert.match(text, /<meta name="helpline" content="https:\/\/help\.example\/\?a=1&amp;b=%222%22">/);
  assert.equal(text.match(/name="changeover"/g).length, 1);
  assert.equal(text.match(/name="helpline"/g).length, 1);
  assert.match(text, /property="og:image" content="http:\/\/127\.0\.0\.1:\d+\/og\.jpg"/);
  assert.match(text, /og:title" content="Calgary Wishing Globe"/);
  assert.doesNotMatch(text, /noindex/);
});

test('a share link previews whose globe it is, escaped, and says nothing about the ballot', async (t) => {
  const g = await serve(t),
    { shareId } = await vote(g, "O'Neil", { use: 'own', idea: 'A secret garden', why: 'Quentina' }),
    gift = await g.get(`/?g=${shareId}&for=Sam`);
  assert.match(gift.text, /og:title" content="O&#39;Neil shook this globe for you, Sam"/);
  assert.doesNotMatch(gift.text, /garden|Quentina/);
  for (const name of ['%3Cb%3E', 'https%3A%2F%2Fbad.example', 'a%40b.example', ''])
    assert.match((await g.get(`/?g=${shareId}&for=${name}`)).text, /og:title" content="O&#39;Neil’s Saddledome"/, name);
  const r = await g.get(`/?g=${shareId}`);
  assert.match(r.text, /og:title" content="O&#39;Neil’s Saddledome"/);
  assert.match(r.text, /name="robots" content="noindex"/);
  assert.doesNotMatch(r.text, /garden|Quentina/);
  assert.match(r.text, /<title>Calgary Wishing Globe<\/title>/);
  for (const q of ['/?g=nothere', '/?g=', '/?g=%3Cscript%3E', `/?g=${'x'.repeat(3000)}`, '/?g=%E0%A4%A']) {
    const p = await g.get(q);
    assert.equal(p.status, 200, q);
    assert.match(p.text, /og:title" content="Calgary Wishing Globe"/);
    assert.doesNotMatch(p.text, /<script>/);
  }
  const out = fillPage(PAGE, { changeover: 0, helplineUrl: 'https://x.example/', owner: `<b>"$&'`, origin: 'https://globe.example' });
  assert.match(out, /&lt;b&gt;&quot;\$&amp;&#39;’s Saddledome/);
  assert.match(out, /content="https:\/\/globe\.example\/og\.jpg"/);
});

// ---------------------------------------------------------------- how the draw works

test('/draw: one still sheet without a script, for anybody, also before the globe is built', async (t) => {
  for (const build of [true, false]) {
    const g = await serve(t, { build }),
      r = await g.get('/draw');
    assert.equal(r.status, 200);
    assert.equal(r.headers['content-type'], 'text/html; charset=utf-8');
    assert.match(r.headers['content-security-policy'], /^default-src 'none'/);
    assert.doesNotMatch(r.text, /<script|<style|\sstyle=|\son\w+=|undefined|null|\[object/i);
    assert.equal(r.text.match(/<h1/g).length, 1);
    const icon = (html) => html.match(/<link rel="icon"[^>]*>/g);
    assert.deepEqual(icon(r.text), build ? icon(PAGE) : ['<link rel="icon" href="data:,">'], 'the same picture on the tab as the globe');
    const css = await g.get('/draw.css');
    assert.equal(css.headers['content-type'], 'text/css; charset=utf-8');
    assert.deepEqual(css.text.match(/url\('[^']+'\)/g), build ? ["url('/assets/sancreek-latin-400-normal-BAalJtBv.woff2')"] : null);
    for (const path of ['/draw', '/draw.css'])
      assert.equal((await g.get(path, { 'if-none-match': (await g.get(path)).headers.etag })).status, 304);
    const away = await g.get('/draw/');
    assert.deepEqual([away.status, away.headers.location], [308, '/draw']);
    assert.equal((await g.get('/draw', {}, 'POST')).status, 405);
    assert.equal((await g.get('/drawn')).status, 404);
  }
});

test('/draw says who may vote, when it closes, how a name is drawn, what is kept, and who holds the draw', async (t) => {
  const plain = (html) =>
      html
        .replace(/<[^>]+>/g, ' ')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' '),
    bare = plain((await (await serve(t)).get('/draw')).text);
  for (const part of [
    /One person, one ballot/,
    /nothing to buy/,
    /closes at midnight in Calgary, as 2027 begins/,
    /Whoever looks after the globe could open that file/,
    /Every ballot has the same chance/,
    /short sum/,
    /30 days to answer/,
    /writes down no internet addresses/,
    /You can delete all of it yourself/,
    /The organizer will be named here before the draw/,
  ])
    assert.match(bare, part);
  assert.doesNotMatch(bare, /legal|lawyer|guarantee/i, 'it is no legal advice, and does not sound like it');
  const g = await serve(t, {
      sponsor: 'Riley & Friends <i>',
      contact: 'hello@globe.example',
      rulesUrl: 'https://globe.example/rules?a=1&b=2',
      changeoverAt: '2027-02-14T18:30:00-07:00',
    }),
    { text } = await g.get('/draw');
  assert.match(text, /This draw is held by Riley &amp; Friends &lt;i&gt;\./);
  assert.match(text, /<a href="mailto:hello@globe\.example">Questions\? hello@globe\.example<\/a>/);
  assert.match(text, /<a href="https:\/\/globe\.example\/rules\?a=1&amp;b=2">Read the full rules<\/a>/);
  assert.match(
    plain(text),
    /closes on February 14, 2027 at 7:30 p\.m\., Calgary time/,
    'by the clocks of Calgary, which stay where they are',
  );
});

test('/draw gives nothing away: it reads the same whoever has voted, and turns to the past when the vote has closed', async (t) => {
  const g = await serve(t),
    before = await g.get('/draw');
  await vote(g, 'Riley', { use: 'music' });
  await vote(g, 'Sam', { use: 'own', idea: 'A zucchini farm' });
  const during = await g.get('/draw');
  assert.equal(during.text, before.text);
  assert.equal(during.headers.etag, before.headers.etag);
  g.clock.time = CHANGEOVER + HOUR;
  const after = await g.get('/draw');
  assert.match(after.text, /When it closed/);
  assert.match(after.text, /closed at midnight in Calgary, as 2027 began/);
  assert.match(after.text, /The organizer has not been named here yet/, 'no promise that is over');
  assert.match(after.text, /The globe itself never tells who voted for what/);
  assert.doesNotMatch(after.text, /Riley|Sam|zucchini/);
});

// ---------------------------------------------------------------- what the page says about itself

/** As much of a browser with this page as the plain words in Settings need. */
const opened = (html) => ({
  querySelector: (sel) => {
    const m = new RegExp(`<meta name="${/name=(\w+)/.exec(sel)[1]}" content="([^"]*)"`).exec(html);
    return m && { content: m[1] };
  },
  createElement: (tag) => ({
    tag,
    attributes: {},
    children: [],
    setAttribute(k, v) {
      this.attributes[k] = v;
    },
    append(...kids) {
      this.children.push(...kids);
    },
  }),
});

test('Settings: always a way to somebody who listens, the one this server names', async (t) => {
  const { listeners, privacy } = await import('../src/ui/kept.js'),
    real = globalThis.document;
  t.after(() => {
    globalThis.document = real;
  });
  const linkOf = async (options) => {
    globalThis.document = opened((await (await serve(t, options)).get('/')).text);
    const walk = (n) => [n, ...(n.children ?? []).flatMap(walk)];
    return walk(listeners()).find((n) => n.tag === 'a').attributes;
  };
  const ours = await linkOf(),
    other = await linkOf({ helplineUrl: 'https://help.example/nz' });
  assert.deepEqual([ours.href, other.href], ['https://988.ca/', 'https://help.example/nz']);
  assert.equal(other.rel, 'noopener noreferrer');
  const kept = privacy({ flags: {}, store: { kind: 'api' } }).join(' ');
  assert.match(kept, /people who run this globe/, 'and it says who can read a ballot');
});

// ---------------------------------------------------------------- the files of the build

test('files: right types, long life for hashed names, compressed once, answered with 304', async (t) => {
  const g = await serve(t);
  await g.site.packed;
  const js = await g.get('/assets/index-BkPuoY6n.js', { 'accept-encoding': 'gzip, deflate, br' });
  assert.equal(js.headers['content-type'], 'text/javascript; charset=utf-8');
  assert.equal(js.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.equal(js.headers['content-encoding'], 'br');
  assert.match(brotliDecompressSync(js.data).toString(), /^const snow/);
  assert.equal(js.headers.vary, 'accept-encoding');
  const gz = await g.get('/assets/index-DeIyygwp.css', { 'accept-encoding': 'gzip' });
  assert.equal(gz.headers['content-encoding'], 'gzip');
  assert.equal(gz.headers['content-type'], 'text/css; charset=utf-8');
  assert.match(gunzipSync(gz.data).toString(), /^a\{/);
  const plain = await g.get('/assets/index-DeIyygwp.css', { 'accept-encoding': 'br;q=0, identity' });
  assert.equal(plain.headers['content-encoding'], undefined);
  assert.match(plain.text, /^a\{/);
  assert.equal(plain.headers['x-content-type-options'], 'nosniff');
  const font = await g.get('/assets/sancreek-latin-400-normal-BAalJtBv.woff2', { 'accept-encoding': 'br' });
  assert.equal(font.headers['content-type'], 'font/woff2');
  assert.equal(font.headers['content-encoding'], undefined);
  assert.match(font.headers['cache-control'], /immutable/);
  const og = await g.get('/og.jpg');
  assert.equal(og.headers['content-type'], 'image/jpeg');
  assert.equal(og.headers['cross-origin-resource-policy'], 'cross-origin');
  assert.doesNotMatch(og.headers['cache-control'], /immutable/);
  const manifest = await g.get('/app.webmanifest');
  assert.equal(manifest.headers['content-type'], 'application/manifest+json; charset=utf-8');
  assert.equal(manifest.headers['cache-control'], 'no-cache');
  for (const path of ['/', '/og.jpg', '/app.webmanifest', '/assets/index-BkPuoY6n.js']) {
    const { headers } = await g.get(path),
      again = await g.get(path, { 'if-none-match': headers.etag });
    assert.equal(again.status, 304, path);
    assert.equal(again.text, '');
  }
  const head = await g.get('/og.jpg', {}, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.headers['content-length'], '7');
  assert.equal(head.text, '');
  assert.equal((await g.get('/', {}, 'POST')).status, 405);
});

test('no path leads out of the folder, and hidden files stay hidden', async (t) => {
  const g = await serve(t);
  await vote(g, 'Riley', { use: 'music' });
  for (const path of [
    '/../secret.txt',
    '/..%2fsecret.txt',
    '/%2e%2e/secret.txt',
    '/assets/../../secret.txt',
    '/assets/%2e%2e%2f%2e%2e%2fsecret.txt',
    '//etc/passwd',
    '/..\\secret.txt',
    '/.env',
    '/assets',
    '/assets/',
    '/index.html%00.js',
    '/%E0%A4%A',
    '/__proto__',
    '/nothing.js',
    '/data/ballots.csv',
    '/../data/ballots.csv',
    '/..%2fdata%2fclaims.csv',
  ]) {
    const r = await g.get(path);
    assert.equal(r.status, 404, path);
    assert.doesNotMatch(r.text, /secret|KEY=|root:|Riley/, path);
    assert.match(r.headers['content-security-policy'], /default-src 'none'/);
  }
});

test('without a build it says what to do, and finds the build once it is there', async (t) => {
  const g = await serve(t, { build: false }),
    r = await g.get('/');
  assert.equal(r.status, 503);
  assert.match(r.text, /npm run build/);
  g.put();
  assert.equal((await g.get('/')).status, 200);
  assert.equal((await g.get('/og.jpg')).status, 200);
});
