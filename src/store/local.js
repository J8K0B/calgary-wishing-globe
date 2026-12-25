// LocalStore: the globe without a server. Its visitors live in local storage and follow the same rules as on the server (shared/ledger.js), with the
// same changeover and the same one ballot each. But nobody collects these ballots: they are not counted, and they are not in the draw. `counted` says so,
// and the page has to say so too.
//
// For a look at New Year without a server there is a play with made-up voters (shared/crowd.js), in which the draw is held here. It keeps nothing:
//   ?demo=1       you join a crowd that has voted      ?demo=voted   your ballot is in the hat as well, and somebody else is drawn
//                                                      ?demo=won     your ballot is in the hat as well, and it is yours that is drawn
// Together with ?time=2027-01-01T00:20:00 they show the three letters: missed, voted, won.
import { screenWords } from '../../shared/care.js';
import { Ledger, Problem, TABLES } from '../../shared/ledger.js';
import { checkFirstName } from '../../shared/names.js';
import { tidyText } from '../../shared/text.js';
import { hatCheck, readHatCheck } from '../../shared/words.js';
import { GLOBE, Keep, StoreError } from './keep.js';

const SIGNS = '23456789bcdfghjkmnpqrstvwxz';
/** A whole number below n, evenly spread. */
const random = (n) => {
  const box = new Uint32Array(1),
    most = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(box);
  while (box[0] >= most);
  return box[0] % n;
};
const sign = (n) => Array.from({ length: n }, () => SIGNS[random(SIGNS.length)]).join('');
const newId = (kind) => (kind === 'share' ? sign(14) : `${kind[0]}_${sign(16)}`);
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** What care.js says about the words on a ballot. It reads beside the page: the long patterns take half a second to compile, and the snow must
 *  not stand still in the very moment a ballot falls into the hat. Where no worker may run, or none answers, the page reads by itself. */
const read = (text) =>
  new Promise((done) => {
    const here = () => screenWords(text);
    if (!text.trim()) {
      done('');
      return;
    }
    let w;
    try {
      w = new Worker(new URL('./read.worker.js', import.meta.url), { type: 'module' });
    } catch {
      done(here());
      return;
    }
    const end = (flag) => {
        clearTimeout(late);
        w.terminate();
        done(flag ?? here());
      },
      late = setTimeout(end, 8000);
    w.onmessage = (e) => end(e.data);
    w.onerror = () => end();
    w.postMessage([text]);
  });

// ---- share links without a server. Nobody can look an id up, so the link itself carries what the globe has to show, the
// first name and the first day, veiled with its own id: the address gives nothing away to somebody reading over a shoulder.
const veil = (key, bytes) => {
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return bytes.map((b) => {
    h = Math.imul(h ^ (h >>> 13), 16777619) + 1;
    return b ^ (h >>> 24);
  });
};
const seal = (v) =>
  `${v.share_id}.${btoa(
    String.fromCharCode(...veil(v.share_id, new TextEncoder().encode(`${new Date(v.created_at).toLocaleDateString('sv')}${v.first_name}`))),
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')}`;
function unseal(id) {
  const [key, sealed] = id.split('.');
  if (!sealed) return null;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(
      veil(
        key,
        Uint8Array.from(atob(sealed.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
      ),
    );
    const name = checkFirstName(text.slice(10)),
      since = Date.parse(`${text.slice(0, 10)}T12:00`); // noon, so that it is the same day wherever the friend lives
    return name.ok && Number.isFinite(since) ? { firstName: name.value, since: new Date(since).toISOString() } : null;
  } catch {
    return null;
  }
}

export class LocalStore {
  kind = 'local';
  counted = false; // nobody collects these ballots
  constructor(ctx, { keep = new Keep(), demo = '' } = {}) {
    this.keep = demo ? new Keep(null) : keep; // made-up people never mix with what this browser really keeps
    this.demo = demo;
    this.ledger = new Ledger({ now: () => ctx.clock.now(), changeover: () => ctx.clock.changeover, newId });
    this.text = null; // the tables as they were last read or written
  }

  /** Takes in what is stored, also what another tab has written since. */
  #read() {
    const text = this.keep.get(GLOBE);
    if (text === this.text) return;
    let data = {};
    try {
      data = JSON.parse(text) ?? {};
    } catch {
      /* unreadable: an empty globe is better than none */
    }
    this.ledger.load(
      Object.fromEntries(
        Object.keys(TABLES).map((name) => [name, Array.isArray(data[name]) ? data[name].filter((r) => r && typeof r === 'object') : []]),
      ),
    );
    this.text = text;
  }
  #write() {
    const tables = Object.keys(TABLES).map((name) => [name, this.ledger[name]]);
    if (!tables.some(([, t]) => t.stale || t.added.length)) return;
    for (const [, t] of tables) t.written();
    const filled = tables.filter(([, t]) => t.rows.size);
    if (filled.length)
      this.keep.set(GLOBE, (this.text = JSON.stringify(Object.fromEntries(filled.map(([name, t]) => [name, [...t.rows.values()]])))));
    else {
      this.text = null;
      this.keep.remove(GLOBE);
    }
  }
  /** Local storage does not wait, so reading, thinking and writing happen in one go and no other tab comes between. */
  async #do(work) {
    if (this.demo) await (this.invited ??= this.#invite());
    try {
      this.#read();
      if (this.demo) this.#settle();
      const out = work(this.ledger);
      this.#write();
      return out;
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      this.text = undefined;
      throw new StoreError(e.code, e.message);
    }
  }
  /** The same for the visitor who is signed in. */
  #mine(work) {
    return this.#do((l) => {
      const id = this.keep.session('local')?.visitorId;
      if (!id || !l.visitors.get(id)) {
        this.keep.setSession('local', null);
        throw new Problem(401, 'unauthorized', 'This globe does not know you yet.');
      }
      return work(l, id);
    });
  }
  #visitor(l, id) {
    return { ...l.me(id).visitor, shareId: seal(l.visitors.get(id)) };
  }

  get session() {
    const s = this.keep.session('local');
    if (!s) return null;
    this.#read();
    const v = this.ledger.visitors.get(s.visitorId);
    return v
      ? {
          visitorId: v.id,
          firstName: v.first_name,
          since: v.created_at,
          shareId: seal(v),
          ...(v.hat_check ? { hatCheck: v.hat_check } : {}),
        }
      : null; // on the visitor's own device a hash would hide nothing
  }

  register({ firstName, tz = zone() }) {
    return this.#do((l) => {
      let code;
      do code = hatCheck(random);
      while (l.byHatCheck(code));
      const v = l.addVisitor({ firstName, tz, hatCheck: code });
      this.keep.setSession('local', { visitorId: v.id });
      if (this.demo) this.#join(l, v);
      return { visitor: this.#visitor(l, v.id), hatCheck: code };
    });
  }
  restore(typed) {
    return this.#do((l) => {
      const v = l.byHatCheck(readHatCheck(typed));
      if (!v) throw new Problem(404, 'not-found', 'No globe answers to these words.');
      this.keep.setSession('local', { visitorId: v.id });
      return { visitor: this.#visitor(l, v.id) };
    });
  }
  /** From now on nothing is written down. */
  async guest(firstName) {
    if (!this.demo) {
      this.keep = new Keep(null);
      this.text = undefined;
    }
    return this.#do((l) => {
      const v = l.addVisitor({ firstName, tz: zone() });
      this.keep.setSession('local', { visitorId: v.id });
      if (this.demo) this.#join(l, v);
      return { visitor: this.#visitor(l, v.id) };
    });
  }

  // ---- the play with made-up voters
  async #invite() {
    const { crowd } = await import('../../shared/crowd.js');
    this.keep.set(GLOBE, JSON.stringify(crowd({ closesAt: this.ledger.changeover() })));
  }
  /** ?demo=voted, ?demo=won: the visitor's ballot is the last one that went into the hat. */
  #join(l, v) {
    if (this.demo === '1') return;
    const ballots = [...l.ballots.rows.values()],
      at = new Date(Math.min(l.now(), l.changeover() - 36e5)).toISOString();
    v.created_at = at;
    ballots.push({ number: ballots.length + 1, cast_at: at, visitor_id: v.id, first_name: v.first_name, use: 'music' });
    l.load({ ballots });
  }
  #settle() {
    if (this.demo === '1') this.ledger.settle(random);
    else if (this.keep.session('local')) this.ledger.settle(this.demo === 'won' ? (n) => n - 1 : (n) => random(n - 1));
  }

  me() {
    return this.#mine((l, id) => ({ ...l.me(id), visitor: this.#visitor(l, id) }));
  }
  /** Casts the visitor's ballot, or changes it. */
  async vote({ use, idea = '', why = '' }) {
    const flag = await read(`${tidyText(idea)}\n${tidyText(why)}`);
    return this.#mine((l, id) => ({ ballot: l.cast(id, { use, idea, why }, { flag }) }));
  }
  letterRead() {
    return this.#mine((l, id) => {
      l.letterRead(id);
    });
  }
  claim(form) {
    return this.#mine((l, id) => ({ outcome: l.claim(id, form) }));
  }
  discover(eggId) {
    return this.#mine((l, id) => {
      l.discover(id, eggId);
    });
  }
  // a friend in another browser cannot be connected
  link(shareId) {
    const [key] = String(shareId).split('.');
    return this.#mine((l, id) => {
      if (l.byShare(key) || !unseal(String(shareId))) l.link(id, key);
    });
  }
  globe(shareId) {
    return this.#do((l) => {
      const id = String(shareId),
        [key] = id.split('.'),
        far = !l.byShare(key) && unseal(id);
      return far ? { ...far, brandCount: null, voted: null } : l.globe(key);
    });
  }
  stats() {
    return this.#do((l) => l.stats());
  }
  async erase() {
    await this.#mine((l, id) => {
      l.erase(id);
    });
    this.keep.setSession('local', null);
  }
  /** Signs out on this device. Everything stays, and the hat check brings it back. */
  async leave() {
    this.keep.setSession('local', null);
  }
}

export const createLocalStore = (ctx, options = {}) => {
  const demo = ctx.flags?.params?.get('demo');
  return new LocalStore(ctx, { demo: ['1', 'voted', 'won'].includes(demo) ? demo : '', ...options });
};
