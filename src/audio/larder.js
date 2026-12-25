import { FIRST, TABLE } from './table.js';

// Keeps finished takes and sees to it that new ones are made. Every take has only so many plays in it; then the kitchen makes another
// one with another seed, and the old one goes. What is made first stays for good. Long and rare ones come and go, and the one that nobody has wanted for longest goes first.
// The kitchen (recipes/cook.worker.js) keeps the order book itself: a page that draws slowly answers only once a frame, and nobody should wait for that.
const ROOM = 12e6, // bytes for what comes and goes; what stays (about 29 MB) and the loops that are running come on top
  STAYS = new Set(FIRST);

export class Larder {
  /** make(channels, rate) -> AudioBuffer */
  constructor(rate, make) {
    this.rate = rate;
    this.make = make;
    this.shelves = new Map();
    this.orders = new Map();
    this.waiting = new Map();
    this.job = 0;
    this.now = 0;
    this.bytes = 0;
    this.made = 0;
    this.seed = (Math.random() * 4294967296) >>> 0;
    this.worker = null;
    this.cook = null;
    this.busy = false;
    this.closed = false;
    this.playing = () => new Set(); // the buffers that sound just now: throwing them out would free nothing
    try {
      this.worker = new Worker(new URL('./recipes/cook.worker.js', import.meta.url), { type: 'module', name: 'sound' });
      this.worker.addEventListener('message', ({ data }) => this.arrive(data));
      this.worker.addEventListener('error', (e) => {
        e.preventDefault();
        this.stayHome();
      });
    } catch {
      this.worker = null;
    }
  }
  /** No worker (an old browser, a strict policy): cook here, one sound at a time, when the page has nothing better to do. */
  stayHome() {
    this.worker?.terminate();
    this.worker = null;
    this.next();
  }

  /** The kitchen has nothing to do. */
  get idle() {
    return !this.orders.size;
  }
  shelf(name) {
    let s = this.shelves.get(name);
    if (!s) {
      s = { name, takes: [], next: 0, asked: 0, used: 0 };
      this.shelves.set(name, s);
    }
    return s;
  }
  /** A take to play now, or null when there is none yet (then one is being made). */
  take(name, now = 0, soon = true) {
    const s = this.shelf(name),
      row = TABLE[name]?.[2] || {},
      want = row.takes || 1;
    s.used = this.now = Math.max(this.now, now);
    if (s.takes.length + s.asked < want) this.order(name, soon && !s.takes.length);
    if (!s.takes.length) return null;
    const t = s.takes[s.next % s.takes.length];
    s.next = (s.next + 1) % s.takes.length;
    t.plays++;
    // it stays until its successor is here
    if (name[0] !== '~' && t.plays >= (row.uses || 3) && !t.old) {
      t.old = true;
      this.order(name, false);
    }
    return t.buffer;
  }
  /** The same, but waits. Resolves with null when it cannot be made. */
  fetch(name, now = 0) {
    const t = this.take(name, now);
    if (t) return Promise.resolve(t);
    if (this.shelf(name).spoilt || this.closed) return Promise.resolve(null);
    return new Promise((ok) => {
      const w = this.waiting.get(name);
      if (w) w.push(ok);
      else this.waiting.set(name, [ok]);
      this.worker?.postMessage({ hurry: name });
    }).then(() => (this.shelves.get(name)?.takes.length ? this.take(name, now) : null));
  }
  /** These will be wanted until then, although nobody takes one just now. */
  hold(names, until) {
    for (const n of names) this.shelf(n).used = until;
  }
  /** Have these ready. */
  prepare(names) {
    for (const n of names) {
      const s = this.shelf(n),
        want = TABLE[n]?.[2]?.takes || 1;
      for (let k = s.takes.length + s.asked; k < Math.min(want, 2); k++) this.order(n, false);
    }
  }

  order(name, soon = true) {
    const s = this.shelf(name);
    if (s.spoilt || this.closed) return;
    s.asked++;
    const id = ++this.job,
      seed = (this.seed = (this.seed + 0x9e3779b9) >>> 0),
      o = { id, name, seed, rate: this.rate, soon };
    this.orders.set(id, o);
    if (this.worker) this.worker.postMessage(o);
    else this.next();
  }
  /** Only where there is no worker. */
  next() {
    if (this.closed || this.worker || this.busy || !this.orders.size) return;
    this.busy = true;
    let o = null;
    for (const q of this.orders.values())
      if (!o || (this.waiting.has(q.name) && !this.waiting.has(o.name)) || (q.soon && !o.soon && !this.waiting.has(o.name))) o = q;
    const idle = globalThis.requestIdleCallback || ((f) => setTimeout(f, 60)),
      done = (r) => {
        this.busy = false;
        this.arrive({ id: o.id, ...r });
      };
    (this.cook ??= import('./recipes/cook.js'))
      .then(({ cook }) =>
        idle(
          () => {
            if (this.closed) return;
            let r;
            try {
              r = cook(o.name, o.seed, this.rate);
            } catch (e) {
              r = { error: String(e) };
            }
            done(r);
          },
          { timeout: this.waiting.has(o.name) ? 60 : 700 },
        ),
      )
      .catch(() => done({ error: 'no kitchen' }));
  }
  arrive({ id, channels, rate, error }) {
    const j = this.orders.get(id);
    if (!j || this.closed) return;
    this.orders.delete(id);
    const s = this.shelf(j.name);
    s.asked--;
    let buffer = null;
    if (!error)
      try {
        buffer = this.make(channels, rate);
      } catch (e) {
        error = e;
      }
    // asked once, said once
    if (buffer) {
      const size = channels.length * channels[0].length * 4,
        i = s.takes.findIndex((t) => t.old);
      if (i >= 0) {
        this.bytes -= s.takes[i].size;
        s.takes.splice(i, 1);
      }
      s.takes.push({ buffer, size, plays: 0, old: false });
      s.next = s.takes.length - 1;
      s.used = this.now;
      this.bytes += size; // new counts as used, or what was made ahead of time would be the first to go
      this.made++;
      this.tidy(s);
    } else {
      s.spoilt = true;
      if (!this.told) {
        this.told = true;
        console.warn(`[audio] "${j.name}" could not be made: ${error}`);
      }
    }
    const w = this.waiting.get(j.name);
    if (w) {
      this.waiting.delete(j.name);
      for (const ok of w) ok();
    }
    this.next();
  }
  tidy(keep) {
    const playing = this.playing(),
      loose = [...this.shelves.values()].filter(
        (s) => s !== keep && s.takes.length && !STAYS.has(s.name) && !s.takes.some((t) => playing.has(t.buffer)),
      ),
      weigh = (s) => s.takes.reduce((n, t) => n + t.size, 0);
    let all = loose.reduce((n, s) => n + weigh(s), 0);
    for (const s of loose.sort((a, b) => a.used - b.used)) {
      if (all <= ROOM) return;
      const w = weigh(s);
      all -= w;
      this.bytes -= w;
      s.takes.length = 0;
    }
  }
  close() {
    this.closed = true;
    this.worker?.terminate();
    this.worker = null;
    this.orders.clear();
    this.shelves.clear();
    for (const w of this.waiting.values()) for (const ok of w) ok();
    this.waiting.clear();
  }
}
