// Serves dist/ and the page /draw. Only files that were there when the folder was read can be asked for, so no path leads out of it.
// Texts are compressed once: with gzip before the first visitor, with brotli as soon as there is time.
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip, gzipSync } from 'node:zlib';
import { checkFirstName } from '../shared/names.js';
import { drawPage, drawStyle, facesIn } from './draw-page.js';
import { addressOf, originOf, pageHeaders } from './headers.js';
import { fillPage } from './page.js';

const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  map: 'application/json; charset=utf-8',
  webmanifest: 'application/manifest+json; charset=utf-8',
  svg: 'image/svg+xml',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  wasm: 'application/wasm',
  ics: 'text/calendar; charset=utf-8',
  woff2: 'font/woff2',
  woff: 'font/woff',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  ico: 'image/x-icon',
};
const TEXTS = new Set(['js', 'mjs', 'css', 'json', 'map', 'webmanifest', 'svg', 'txt', 'xml', 'wasm']);
const PICTURES = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'ico']);
const HASHED = /[-.][\w-]{8,}\.\w+$/; // index-BkPuoY6n.js
const pack = {
  gzip: (b) => promisify(gzip)(b, { level: 9 }),
  br: (b) => promisify(brotliCompress)(b, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }),
};
const tagOf = (data) => createHash('sha256').update(data).digest('base64url').slice(0, 20);

const note = (title, text) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body><h1>${title}</h1><p>${text}</p></body></html>\n`;
const UNBUILT = note(
  'The globe is not built yet',
  'Run <code>npm run build</code> and load this page again. For development there is <code>npm run dev</code>.',
);
const LOST = note('There is nothing here but snow', 'The globe stands <a href="/">over here</a>.');

export class Site {
  /**
   * root: the folder, or nothing where only /draw is wanted; app: from createApp, for the name behind a share link and the end of the vote;
   * settings: from readSettings; faces: the typefaces of /draw, if they are not to be found in the folder.
   */
  constructor({ root, app, settings = app.settings, faces }) {
    Object.assign(this, { root, app, settings, faces });
    this.files = new Map();
    this.page = null;
    this.style = null; // of /draw, which uses the typefaces that were built
    this.seen = '';
    this.looking = null;
  }

  /** Reads the folder if index.html is new, so a build beside the running server is picked up. True if there is a page. */
  look() {
    return (this.looking ??= (async () => {
      const s = this.root ? await stat(join(this.root, 'index.html')).catch(() => null) : null,
        mark = s ? `${s.mtimeMs} ${s.size}` : '';
      if (mark !== this.seen) {
        const files = new Map();
        if (mark)
          for (const d of await readdir(this.root, { recursive: true, withFileTypes: true })) {
            if (!d.isFile() || d.name.startsWith('.')) continue;
            const path = join(d.parentPath, d.name),
              url = path.slice(this.root.length).split(/[\\/]/).filter(Boolean).join('/'),
              ext = extname(d.name).slice(1).toLowerCase();
            if (url !== 'index.html')
              files.set(`/${url}`, {
                path,
                ext,
                type: TYPES[ext] ?? 'application/octet-stream',
                lasting: url.startsWith('assets/') && HASHED.test(d.name),
              });
          }
        const page = mark ? await readFile(join(this.root, 'index.html'), 'utf8') : null,
          texts = [...files.values()].filter((f) => TEXTS.has(f.ext));
        await Promise.all(
          texts.map(async (f) => {
            await this.#read(f);
            f.gzip = await pack.gzip(f.data);
          }),
        );
        this.files = files;
        this.style = null;
        this.page = page;
        this.seen = mark;
        this.packed = (async () => {
          for (const f of texts) {
            const br = await pack.br(f.data);
            if (br.length < f.gzip.length) f.br = br;
          }
        })().catch(() => {});
      }
      return this.page !== null;
    })().finally(() => {
      this.looking = null;
    }));
  }
  async #read(f) {
    if (!f.data) {
      const data = await readFile(f.path);
      f.tag = tagOf(data);
      f.data = data;
    }
    return f;
  }

  async handle(req, res) {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        this.#send(req, res, 405, { allow: 'GET, HEAD', 'content-type': TYPES.txt }, Buffer.from('This page can only be looked at.\n'));
        return;
      }
      let path = req.url.split(/[?#]/)[0];
      try {
        path = decodeURIComponent(path);
      } catch {
        path = '';
      }
      if (path === '/' || path === '/index.html') {
        await this.#sendPage(req, res);
        return;
      }
      if (path === '/draw' || path === '/draw.css') {
        await this.#sendDraw(req, res, path);
        return;
      }
      if (path === '/draw/') {
        this.#send(req, res, 308, { location: '/draw', 'content-type': TYPES.txt }, Buffer.from('/draw\n'));
        return;
      }
      let f = this.files.get(path);
      if (!f && (await this.look())) f = this.files.get(path);
      if (!f) {
        this.#send(req, res, 404, { 'content-type': TYPES.html, 'cache-control': 'no-cache' }, Buffer.from(LOST));
        return;
      }
      await this.#read(f);
      const headers = {
        'content-type': f.type,
        'cache-control': f.lasting ? 'public, max-age=31536000, immutable' : PICTURES.has(f.ext) ? 'public, max-age=3600' : 'no-cache',
      };
      if (PICTURES.has(f.ext)) headers['cross-origin-resource-policy'] = 'cross-origin'; // link previews show the picture elsewhere
      this.#send(req, res, 200, headers, f.data, f);
    } catch (e) {
      if (!res.headersSent)
        this.#send(
          req,
          res,
          500,
          { 'content-type': TYPES.html },
          Buffer.from(note('Something has come loose', 'Please try again in a moment.')),
        );
      else res.destroy(e);
    }
  }

  /** The store, which knows from its folder when the vote closes. Where a file has to be mended first, the settings say it. */
  async #store() {
    const { store } = this.app;
    await store.open().catch(() => {});
    return store;
  }

  /** How the draw works. It can be read before the globe is built, too. */
  async #sendDraw(req, res, path) {
    await this.look();
    const { sponsor, contact, rulesUrl } = this.settings,
      store = await this.#store(),
      css = path.endsWith('.css'),
      icon = /<link\s+rel="icon"[^<>]*>/.exec(this.page ?? '')?.[0],
      text = css
        ? (this.style ??= drawStyle(this.faces ?? facesIn([...this.files.keys()])))
        : drawPage({ closesAt: store.closesAt, closed: store.over, sponsor, contact, rulesUrl, icon }),
      data = Buffer.from(text);
    this.#send(req, res, 200, { 'content-type': css ? TYPES.css : TYPES.html, 'cache-control': 'no-cache' }, data, {
      tag: tagOf(data),
      gzip: gzipSync(data),
    });
  }

  async #sendPage(req, res) {
    if (!(await this.look())) {
      this.#send(req, res, 503, { 'content-type': TYPES.html, 'cache-control': 'no-store' }, Buffer.from(UNBUILT));
      return;
    }
    const { proxies, helplineUrl } = this.settings,
      store = await this.#store(),
      q = new URLSearchParams(req.url.length < 2048 ? req.url.split('?')[1] : ''),
      share = q.get('g'),
      to = checkFirstName(q.get('for') ?? '');
    let owner = '';
    if (share && !this.app.limits?.address.take(addressOf(req, proxies)))
      owner = await store.run((l) => l.globe(share).firstName).catch(() => ''); // an unknown link gets the plain page, and the page says so
    const data = Buffer.from(
      fillPage(this.page, {
        changeover: store.closesAt,
        helplineUrl,
        owner,
        friend: to.ok ? to.value : '',
        origin: originOf(req, proxies),
      }),
    );
    this.#send(req, res, 200, { 'content-type': TYPES.html, 'cache-control': 'no-cache' }, data, {
      tag: tagOf(data),
      gzip: gzipSync(data),
    });
  }

  #send(req, res, status, headers, data, { tag, gzip: gz, br } = {}) {
    const out = { ...pageHeaders(req), ...headers },
      wants = String(req.headers['accept-encoding'] ?? ''),
      can = (name) => new RegExp(`(?:^|,)\\s*${name}\\s*(?:;\\s*q=(?!0(?:\\.0*)?\\s*(?:,|$))[\\d.]+\\s*)?(?=,|$)`, 'i').test(wants);
    if (gz) out.vary = 'accept-encoding';
    if (tag) {
      out.etag = `W/"${tag}"`;
      if (String(req.headers['if-none-match'] ?? '').includes(tag)) {
        delete out['content-type'];
        res.writeHead(304, out);
        res.end();
        return;
      }
    }
    const body = br && can('br') ? br : gz && can('gzip') ? gz : data;
    if (body === br) out['content-encoding'] = 'br';
    else if (body === gz) out['content-encoding'] = 'gzip';
    out['content-length'] = body.length;
    res.writeHead(status, out);
    res.end(req.method === 'HEAD' ? undefined : body);
  }
}
