// ApiStore: the globe on the server. It remembers who is signed in, tries readings again when the line is bad, and says
// in one word what went wrong. Without a network it still knows the visitor: me() then gives what the server said last.
import { tidyName } from '../../shared/names.js';
import { Keep, StoreError } from './keep.js';

const LAST = 'dome:me'; //    the last answer to GET /api/me: the visitor's own ballot, on the visitor's own device
const AGAIN = [300, 900]; //  ms before a reading is tried again
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const lost = () => new StoreError('offline', 'The globe’s keeper does not answer. Please try again in a moment.');

export class ApiStore {
  #inTab = null; // for a guest: a globe that ends with the tab
  #erasing = false; // a deletion was sent, and no answer came
  constructor(
    ctx,
    {
      keep = new Keep(),
      base = new URL('api/', document.baseURI),
      fetch = (...a) => globalThis.fetch(...a),
      patience = 9000,
      pauses = AGAIN,
    } = {},
  ) {
    Object.assign(this, { ctx, keep, base, fetch, patience, pauses });
  }
  get kind() {
    return this.#inTab ? 'local' : 'api';
  }
  /** Ballots cast here are counted and are in the draw. */
  get counted() {
    return !this.#inTab;
  }

  /** 'yes'; 'no' if something else answers, as on a host for static files; 'silent' if nobody does within `ms`. */
  async answers(ms) {
    const asked = Date.now();
    try {
      const r = await this.#send('health', { cache: 'no-store' }, ms),
        busy = r.data?.error?.code === 'rate-limited'; // too many ask from this address just now, but the server is there
      if (r.data?.ok !== true && !busy) return r.status < 500 && r.status !== 429 ? 'no' : 'silent';
      const then = Date.parse(r.date);
      if (Number.isFinite(then)) this.ctx.clock.agree?.(then + 500 + (Date.now() - asked) / 2); // the answer carries the second in which it was written
      return 'yes';
    } catch {
      return 'silent';
    }
  }
  async #send(path, options, ms) {
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), ms);
    try {
      const r = await this.fetch(new URL(path, this.base), { ...options, signal: stop.signal }),
        text = await r.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {
        /* not ours */
      }
      return { status: r.status, data, date: r.headers.get('date') };
    } finally {
      clearTimeout(timer);
    }
  }

  /** One request. Returns the answer, or undefined for 204. */
  async #ask(method, path, body, { token = null, again = method === 'GET', keepalive = false } = {}) {
    const headers = { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) };
    for (let i = 0; ; i++) {
      const { status = 0, data } = await this.#send(
        path,
        { method, headers, cache: 'no-store', keepalive, body: body && JSON.stringify(body) },
        this.patience,
      ).catch(() => ({}));
      if (status === 204) return undefined;
      if (status >= 200 && status < 300 && data) return data;
      if (status >= 400 && status < 500 && data?.error) throw new StoreError(data.error.code, data.error.message);
      if (!again || i >= this.pauses.length) throw lost();
      await pause(this.pauses[i]);
    }
  }
  /** One request of the visitor who is signed in. */
  async #mine(method, path, body, options) {
    const s = this.keep.session('api'),
      unknown = () => new StoreError('unauthorized', 'This globe no longer knows you. Your hat check may bring it back.');
    if (!s) throw unknown();
    try {
      return await this.#ask(method, path, body, { ...options, token: s.token });
    } catch (e) {
      if (e.code !== 'unauthorized') throw e;
    }
    // The token is refused. If the hat check still opens the globe, nobody need notice; if not, this browser forgets the visitor.
    const back =
      s.hatCheck &&
      (await this.#ask('POST', 'sessions', { hatCheck: s.hatCheck }).catch((e) => {
        if (e.code !== 'not-found') throw e;
      }));
    if (!back) {
      this.#forget();
      throw unknown();
    }
    this.keep.setSession('api', { ...s, ...back });
    return this.#ask(method, path, body, { ...options, token: back.token });
  }

  get session() {
    if (this.#inTab) return this.#inTab.session;
    const { token, ...known } = this.keep.session('api') ?? {};
    return token ? known : null;
  }
  #remember(v, { token, hatCheck }) {
    this.keep.setSession('api', {
      token,
      visitorId: v.id,
      firstName: v.firstName,
      since: v.since,
      shareId: v.shareId,
      ...(hatCheck ? { hatCheck } : {}),
    });
  }
  #forget() {
    this.keep.setSession('api', null);
    this.keep.remove(LAST);
  }
  /** What the server said last about the visitor who is signed in, or null. */
  #last() {
    try {
      const me = JSON.parse(this.keep.get(LAST));
      return me?.visitor?.id === this.keep.session('api')?.visitorId ? me : null;
    } catch {
      return null;
    }
  }

  async register({ firstName, tz = Intl.DateTimeFormat().resolvedOptions().timeZone }) {
    const { visitorId, token, hatCheck, shareId } = await this.#ask('POST', 'visitors', { firstName, tz });
    const visitor = {
      id: visitorId,
      firstName: tidyName(firstName),
      since: new Date(this.ctx.clock.now()).toISOString(),
      shareId,
      brandCount: 0,
      friends: 0,
      friendsVoted: 0,
    };
    this.#forget();
    this.#remember(visitor, { token, hatCheck });
    return { visitor, hatCheck };
  }
  async restore(typed) {
    const { token } = await this.#ask('POST', 'sessions', { hatCheck: String(typed) }),
      { visitor } = await this.#ask('GET', 'me', null, { token });
    const { readHatCheck } = await import('../../shared/words.js'); // the list of words is only needed here
    this.#forget();
    this.#remember(visitor, { token, hatCheck: readHatCheck(typed) });
    return { visitor };
  }
  /** The server never hears of a guest, and this browser forgets them with the tab. */
  async guest(firstName) {
    const { createLocalStore } = await import('./local.js');
    this.#inTab = createLocalStore(this.ctx, { keep: new Keep(null) });
    return this.#inTab.guest(firstName);
  }

  async me() {
    if (this.#inTab) return this.#inTab.me();
    let me;
    try {
      me = await this.#mine('GET', 'me');
    } catch (e) {
      if (e.code !== 'offline' && e.code !== 'rate-limited') throw e;
      me = this.#last();
      if (!me) throw e;
      return { ...me, offline: true };
    }
    const s = this.keep.session('api');
    // the keeper may have corrected a name
    if (s) {
      this.#remember(me.visitor, s);
      this.keep.set(LAST, JSON.stringify(me));
    }
    return me;
  }
  /** Casts the visitor's ballot, or changes it. Sending it twice does no harm: it stays the same ballot. */
  async vote({ use, idea = '', why = '' }) {
    if (this.#inTab) return this.#inTab.vote({ use, idea, why });
    const answer = await this.#mine('PUT', 'ballot', { use, idea, why }, { again: true });
    this.#keepLast({ ballot: answer.ballot });
    return answer;
  }
  async claim(form) {
    if (this.#inTab) return this.#inTab.claim(form);
    const answer = await this.#mine('POST', 'claim', form);
    this.#keepLast({ outcome: answer.outcome });
    return answer;
  }
  #keepLast(news) {
    const me = this.#last();
    if (me) this.keep.set(LAST, JSON.stringify({ ...me, ...news }));
  }
  // These may be sent while the page is closing, and sending them twice does no harm.
  async letterRead() {
    await (this.#inTab ? this.#inTab.letterRead() : this.#mine('POST', 'letter', {}, { again: true, keepalive: true }));
  }
  async discover(eggId) {
    await (this.#inTab ? this.#inTab.discover(eggId) : this.#mine('POST', 'discoveries', { eggId }, { again: true, keepalive: true }));
  }
  async link(shareId) {
    if (!this.#inTab) await this.#mine('POST', 'links', { shareId }, { again: true });
  }
  globe(shareId) {
    return this.#ask('GET', `globes/${encodeURIComponent(shareId)}`);
  }
  stats() {
    return this.#ask('GET', 'stats');
  }
  async erase() {
    if (this.#inTab) return this.#inTab.erase();
    try {
      await this.#mine('DELETE', 'me');
    } catch (e) {
      // Nobody there knows this visitor any more: the deletion before this one has arrived, and only its answer was lost on the way.
      const done = this.#erasing && e.code === 'unauthorized';
      this.#erasing = e.code === 'offline';
      if (!done) throw e;
    }
    return this.#forget();
  }
  /** Signs out on this device. Everything stays, and the hat check brings it back. */
  async leave() {
    return this.#inTab ? this.#inTab.leave() : this.#forget();
  }
}
