// What the tests share: a globe on a port of its own, with a clock that can be moved, a ledger without a server, and a browser without a window.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.js';
import { readCsv } from '../server/csv.js';
import { Ledger } from '../shared/ledger.js';

export const CHANGEOVER = Date.parse('2027-01-01T00:00:00-06:00'),
  DAY = 864e5,
  HOUR = 36e5;

/** A folder that is gone after the test. */
export function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'globe-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A clock like ctx.clock on the client, which tests can turn. */
export const makeClock = (start = CHANGEOVER - 10 * DAY) => ({
  time: start,
  changeover: CHANGEOVER,
  now() {
    return this.time;
  },
});

/**
 * The API on a free port. `said` collects every body it ever sent, `warned` what it logged.
 * call(method, path, { token, body, headers }) -> { status, body, headers }
 */
export async function startApp(t, options = {}) {
  const clock = options.clock ?? makeClock(),
    dataDir = options.dataDir ?? folder(t),
    said = [],
    warned = [];
  const app = createApp({
    dataDir,
    changeoverAt: CHANGEOVER,
    limitScale: 100,
    hatCost: 256,
    now: () => clock.now(),
    warn: (text) => warned.push(text),
    ...options,
  });
  const server = createServer(app.handle);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/api/`;
  async function call(method, path, { token, body, headers = {}, raw } = {}) {
    const r = await fetch(new URL(path, base), {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const text = await r.text();
    said.push({ method, path, token, text });
    return { status: r.status, headers: r.headers, body: text ? JSON.parse(text) : undefined };
  }
  const stop = async () => {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await app.close();
  };
  t.after(stop);
  const file = (name) => join(dataDir, name.includes('.') ? name : `${name}.csv`),
    read = (name) => {
      try {
        return readFileSync(file(name), 'utf8');
      } catch {
        return '';
      }
    };
  return {
    app,
    call,
    clock,
    dataDir,
    base,
    said,
    warned,
    stop,
    file,
    read,
    write: (name, text) => writeFileSync(file(name), text),
    /** Changes a file by hand. */
    edit: (name, change) => writeFileSync(file(name), change(read(name))),
    /** The rows of a file, as a spreadsheet would show them. */
    rows: (name) => (read(name) ? readCsv(read(name)).rows : []),
    /** Signs up and, if there is a ballot, casts it: 'music', or { use, idea, why }. */
    async visitor(firstName, ballot, tz = 'America/Edmonton') {
      const { body } = await call('POST', 'visitors', { body: { firstName, tz } }),
        v = {
          ...body,
          firstName,
          me: async () => (await call('GET', 'me', { token: body.token })).body,
          call: (method, path, more) => call(method, path, { token: body.token, ...more }),
          vote: (b) => call('PUT', 'ballot', { token: body.token, body: typeof b === 'string' ? { use: b } : b }),
        };
      if (ballot !== undefined) {
        const r = await v.vote(ballot);
        if (r.status !== 200) throw new Error(`${firstName}: ${JSON.stringify(r.body)}`);
        v.ballot = r.body.ballot;
      }
      return v;
    },
  };
}

/** What an answer says in two words: [200, undefined], [409, 'closed'] */
export const code = (r) => [r.status, r.body?.error?.code];

/** A ledger in memory. people('Riley', 'Sam') signs them up; ids are counted, so that a failure can be read. */
export function makeLedger(options = {}) {
  let n = 0;
  const clock = options.clock ?? makeClock(),
    warned = [];
  const ledger = new Ledger({
    now: () => clock.now(),
    changeover: () => clock.changeover,
    newId: (kind) => `${kind[0]}_${String(++n).padStart(4, '0')}`,
    warn: (text) => warned.push(text),
    ...options,
  });
  const people = (...names) => names.map((firstName) => ledger.addVisitor({ firstName, tz: 'America/Edmonton' }));
  return { ledger, clock, warned, people };
}
/** Everything a ledger holds, as it would be read from the files. */
export const tablesOf = (ledger, names) =>
  Object.fromEntries(
    names.map((name) => [
      name,
      [...ledger[name].rows.values()].map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)]))),
    ]),
  );

/** A request with full control over its headers; fetch() would tidy some of them away. */
export const rawRequest = (url, { method = 'GET', headers = {}, body } = {}) =>
  new Promise((done, fail) => {
    const req = request(url, { method, headers, agent: false }, (res) => {
      const parts = [];
      res.on('data', (c) => parts.push(c));
      res.on('end', () =>
        done({ status: res.statusCode, headers: res.headers, data: Buffer.concat(parts), text: Buffer.concat(parts).toString() }),
      );
    });
    req.on('error', fail);
    req.end(body);
  });

/** Local storage without a browser. `room`: how many characters fit in; `closed`: every touch throws, as in some private windows. */
export function makeStorage({ room = Infinity, closed = false } = {}) {
  const map = new Map(),
    check = () => {
      if (box.closed) throw new DOMException('denied', 'SecurityError');
    };
  const box = {
    room,
    closed,
    map,
    get length() {
      check();
      return map.size;
    },
    key(i) {
      check();
      return [...map.keys()][i] ?? null;
    },
    getItem(k) {
      check();
      return map.get(k) ?? null;
    },
    removeItem(k) {
      check();
      map.delete(k);
    },
    setItem(k, v) {
      check();
      const used = [...map].reduce((n, [a, b]) => n + (a === k ? 0 : a.length + b.length), 0);
      if (used + k.length + String(v).length > box.room) throw new DOMException('full', 'QuotaExceededError');
      map.set(k, String(v));
    },
  };
  return box;
}
/** As much of ctx as the stores need. */
export const makeContext = (clock = makeClock(), search = '') => ({
  clock,
  flags: { params: new URLSearchParams(search), guest: new URLSearchParams(search).get('guest') },
});
