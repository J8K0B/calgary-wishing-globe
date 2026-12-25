// The API. createApp() gives a plain (req, res) handler, so the same code runs behind server/index.js and inside Vite.
//
//   const app = createApp({ dataDir, changeoverAt, helplineUrl, dev, now });
//   http.createServer(app.handle)          app.close()          app.store
//
// Errors are { error: { code, message } }. Nothing about visitors is logged, and no route gives the text of a wish, or the
// name it is about, to anyone but its author.
import { VERSION } from '../shared/config.js';
import { Problem, warmUp } from '../shared/ledger.js';
import { createMeaning } from './embeddings.js';
import { API_HEADERS, addressOf, handOf, isForeign, isShared } from './headers.js';
import { createLimits } from './limits.js';
import { createNumbers } from './numbers.js';
import { readSettings } from './settings.js';
import { Store } from './store.js';

const MAX_BODY = 4096,
  MAX_URL = 2048,
  DRAIN = 256 * 1024;

const badRequest = (message) => new Problem(400, 'bad-request', message);
const inTime = (seconds) =>
  seconds === 1 ? 'in a second' : seconds <= 90 ? `in ${seconds} seconds` : `in ${Math.ceil(seconds / 60)} minutes`;
const tooMany = (seconds, what = 'That was a lot at once. Please try again') =>
  Object.assign(new Problem(429, 'rate-limited', `${what} ${inTime(seconds)}.`), { headers: { 'retry-after': String(seconds) } });

/** Reads the body, at most 4 KB of it. A little more is swallowed, so that the refusal arrives before the line is cut. */
const readBody = (req) =>
  new Promise((done, fail) => {
    const parts = [];
    let size = 0;
    const refuse = () =>
      fail(Object.assign(new Problem(413, 'too-large', 'That is more than fits on a plaque.'), { headers: { connection: 'close' } }));
    if (Number(req.headers['content-length']) > DRAIN) {
      refuse();
      return;
    }
    req.on('data', (c) => {
      size += c.length;
      if (size <= MAX_BODY) parts.push(c);
      else if (size > DRAIN) {
        req.pause();
        refuse();
      }
    });
    req.on('end', () => (size > MAX_BODY ? refuse() : done(Buffer.concat(parts).toString('utf8'))));
    req.on('error', () => fail(badRequest('The request broke off.')));
    req.on('close', () => fail(badRequest('The request broke off.')));
  });
async function readJson(req) {
  const text = await readBody(req);
  if (!text.trim()) return {};
  let body;
  try {
    body = JSON.parse(text.replace(/^\ufeff/, ''));
  } catch {
    throw badRequest('The body is not JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('The body has to be a JSON object.');
  return body;
}

/**
 * The routes. `work(ledger, visitorId, asked)` runs in the queue of the store for a visitor who showed their token;
 * `open(ledger, asked)` needs none; `free(asked)` does as it likes. `asked` is { id, body, address, shared, hand, pay }:
 * shared if the address stands for everybody behind a proxy; hand is whoever asks, as numbers.js wants it; pay(limit) takes a
 * token for this address, once in a request, and refuses if there is none.
 */
const routes = ({ store, limits, numbers }) => ({
  health: { GET: { free: () => ({ ok: true, version: VERSION }) } },
  stats: { GET: { open: (l, { hand }) => numbers.read(l, hand) } },
  'globes/:id': { GET: { open: (l, { id }) => l.globe(id) } },
  visitors: {
    POST: {
      free: ({ body, pay }) => {
        pay(limits.signups);
        return store.register(body);
      },
    },
  },
  sessions: {
    POST: {
      async free({ body, address, pay }) {
        // three words can be guessed. So a guess is paid for before it is looked at, or a volley would be free; whoever was right gets it back
        let paid = false;
        try {
          const out = await store.signIn(body.charmCode, () => {
            pay(limits.codes);
            paid = true;
          });
          limits.codes.give(address);
          return out;
        } catch (e) {
          if (paid && e.code !== 'not-found') limits.codes.give(address);
          throw e;
        }
      },
    },
  },
  me: {
    GET: { work: (l, me) => l.me(me) },
    DELETE: {
      work: (l, me, { hand }) => {
        numbers.touched(
          l.me(me).wishes.map((w) => w.id),
          hand,
        );
        l.erase(me);
      },
    },
  },
  wishes: {
    POST: {
      work: (l, me, { body, shared, hand, pay }) => {
        const wish = l.addWish(me, body, {
          first: () => {
            if (!shared)
              pay(limits.firstWishes, 'So many wishes have come from where you are that the fox has to sort them first. Please hang yours');
          },
        });
        numbers.touched([wish.id], hand);
        return { wish };
      },
      after: () => {
        store.learn();
      },
    },
  },
  'wishes/:id': {
    PATCH: {
      work: (l, me, { id, body }) => {
        if (body.status !== 'came_true') throw badRequest('A wish can only be marked as came_true.');
        return { wish: l.cameTrue(me, id) };
      },
    },
    DELETE: {
      work: (l, me, { id, hand }) => {
        l.removeWish(me, id);
        numbers.touched([id], hand);
      },
    },
  },
  'notices/:id/seen': {
    POST: {
      work: (l, me, { id }) => {
        l.seen(me, id);
      },
    },
  },
  discoveries: {
    POST: {
      work: (l, me, { body }) => {
        l.discover(me, body.eggId);
      },
    },
  },
  links: {
    POST: {
      work: (l, me, { body }) => {
        l.link(me, body.shareId);
      },
    },
  },
});

export function createApp(options = {}) {
  const settings = readSettings(options),
    { proxies } = settings;
  const now = options.now ?? Date.now,
    warn = options.warn ?? ((text) => console.warn(`[globe] ${text}`));
  const meaning = createMeaning(settings.embeddings, { warn, fetch: options.fetch });
  const store = new Store({
    dataDir: settings.dataDir,
    now,
    changeover: () => settings.changeover,
    warn,
    meaning,
    charmCost: options.charmCost,
  });
  const limits = createLimits({ scale: settings.limitScale, rates: settings.limits }),
    table = routes({ store, limits, numbers: createNumbers() });
  store
    .open()
    .catch((e) => {
      if (!(e instanceof Problem)) warn(`the data folder cannot be used: ${e.message}`);
    })
    .then(warmUp); // the next request tries again

  /** Which entry of the table a path means: { entry, id }. */
  function find(path) {
    const parts = path.split('/');
    let id = '';
    if (parts.length > 1) {
      try {
        id = decodeURIComponent(parts[1]);
      } catch {
        return {};
      }
      parts[1] = ':id';
    }
    const key = parts.join('/');
    return { entry: Object.hasOwn(table, key) && (parts.length === 1 || id) ? table[key] : null, id };
  }

  let told = false;
  async function answer(req) {
    if (!proxies && !told && req.headers['x-forwarded-for']) {
      told = true;
      warn(
        'Requests arrive through a proxy, so all visitors seem to share one address, and one limit. Set TRUST_PROXY=1 if the proxy is yours.',
      );
    }
    if (isForeign(req, proxies)) throw new Problem(403, 'foreign-origin', 'This globe answers only to its own page.');
    const address = addressOf(req, proxies),
      wait = limits.address.take(address);
    if (wait) throw tooMany(wait);
    if (req.url.length > MAX_URL) throw new Problem(414, 'too-long', 'That address is too long.');
    const { entry, id } = find(
      req.url
        .split('?')[0]
        .replace(/^\/api\/?/, '')
        .replace(/\/$/, ''),
    );
    if (!entry) throw new Problem(404, 'not-found', 'There is nothing here but snow.');
    const route = entry[req.method === 'HEAD' ? 'GET' : req.method];
    if (!route)
      throw Object.assign(new Problem(405, 'not-allowed', 'That cannot be done here.'), {
        headers: { allow: Object.keys(entry).join(', ') },
      });
    const token = route.work && /^Bearer +([\w.~+/=-]+) *$/i.exec(req.headers.authorization ?? '')?.[1];
    if (route.work && !token) throw new Problem(401, 'unauthorized', 'This globe does not know you yet.');
    const body = req.method === 'POST' || req.method === 'PATCH' ? await readJson(req) : {},
      paid = new Set();
    // the store may run the work again
    const pay = (limit, what, key = address) => {
      if (paid.has(limit)) return;
      const s = limit.take(key);
      if (s) throw tooMany(s, what);
      paid.add(limit);
    };
    const asked = { id, body, address, pay, shared: isShared(req, proxies), hand: handOf(req, proxies) };
    if (route.free) return route.free(asked);
    if (route.open) return store.run((l) => route.open(l, asked));
    const result = await store.run((l) => {
      const me = store.visitorOf(l, token);
      pay(limits.visitor, undefined, me);
      return route.work(l, me, asked);
    });
    route.after?.();
    return result;
  }

  /** Answers a request. It never throws and never rejects. */
  async function handle(req, res) {
    let status = 200,
      body,
      headers = API_HEADERS;
    try {
      body = await answer(req);
      if (body === undefined) status = 204;
    } catch (e) {
      const known = e instanceof Problem;
      if (!known) warn(`${req.method} failed: ${settings.dev || options.dev ? e.stack : e.code || e.message}`);
      status = known ? e.status : 500;
      headers = { ...API_HEADERS, ...e.headers };
      body = {
        error: known
          ? { code: e.code, message: e.message }
          : { code: 'internal', message: 'Something in the globe has come loose. Please try again in a moment.' },
      };
    }
    if (res.destroyed || res.headersSent) return;
    if (status === 204) {
      const { 'content-type': _, ...rest } = headers;
      res.writeHead(204, rest);
      res.end();
      return;
    } // eslint-disable-line no-unused-vars
    const text = JSON.stringify(body);
    res.writeHead(status, { ...headers, 'content-length': Buffer.byteLength(text) });
    res.end(req.method === 'HEAD' ? undefined : text);
  }

  return { handle, close: () => store.close(), store, settings, limits };
}
