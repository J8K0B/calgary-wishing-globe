import { flags } from './flags.js';

// Small facts this browser remembers for its visitors: fortunes drawn, shakes, days visited, hints already given.
// Kept apart from the store of the votes and wiped by "erase everything", in every tab. Guests get memory that ends with the tab.
//
//   ctx.memory.get('cards', 0); ctx.memory.set('cards', 5); ctx.memory.add('shakes'); ctx.memory.once('coyote-line')  // true the first time only
//
// What was chosen for the device belongs to everybody who uses it. All the rest belongs to one visitor and is kept under their id, so that nobody
// inherits another's cards, greetings or days in a row. What somebody does before they have a globe goes with them when they get one.
// Whoever looks ahead with ?time= has not really been there: what happens then is written into a book of its own, and only read under such an address.
const REAL = 'dome:mem:',
  AHEAD = 'dome:then:',
  DEVICE = new Set(['muted', 'captions', 'calm', 'quality']);

export class Memory {
  /** id: the visitor whose globe this probably is, from the last visit. belongs() says it for certain. */
  constructor({ guest = !!flags.guest || !!flags.still, id = null, ahead = flags.time != null } = {}) {
    this.guest = guest;
    this.id = id ?? '';
    this.ahead = ahead;
    this.map = new Map();
    this.#load();
    if (!guest) globalThis.addEventListener?.('storage', (e) => this.#heard(e));
  }
  #address(key) {
    return DEVICE.has(key) ? REAL + key : `${this.ahead ? AHEAD : REAL}${this.id}/${key}`;
  }
  /** The fact an entry of the browser's storage stands for, or null if it is none of ours. */
  #fact(address, book) {
    if (!address?.startsWith(book)) return null;
    const s = address.slice(book.length),
      cut = s.indexOf('/');
    return cut < 0 ? (DEVICE.has(s) ? s : null) : s.slice(0, cut) === this.id ? s.slice(cut + 1) : null;
  }
  #load() {
    if (this.guest) return;
    this.map.clear();
    try {
      for (const book of this.ahead ? [REAL, AHEAD] : [REAL])
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i),
            key = this.#fact(k, book);
          if (key !== null) this.#take(key, localStorage.getItem(k));
        }
    } catch {
      this.guest = true;
    }
  }
  #take(key, text) {
    try {
      const v = JSON.parse(text);
      if (v === null) this.map.delete(key);
      else this.map.set(key, v);
    } catch {
      /* unreadable: as if it had never been written */
    }
  }
  /** Another tab has written something down, or wiped it. */
  #heard({ key: address, newValue }) {
    if (address === null) {
      this.map.clear();
      return;
    }
    for (const book of [REAL, AHEAD]) {
      const key = this.#fact(address, book);
      if (key !== null && (newValue === null || address === this.#address(key))) this.#take(key, newValue);
    }
  }

  get(key, fallback = null) {
    return this.map.get(key) ?? fallback;
  }
  set(key, value) {
    this.map.set(key, value);
    if (!this.guest)
      try {
        localStorage.setItem(this.#address(key), JSON.stringify(value));
      } catch {
        /* private mode or full: keep it in memory */
      }
    return value;
  }
  add(key, n = 1) {
    return this.set(key, (Number(this.get(key, 0)) || 0) + n);
  }
  once(key) {
    if (this.get(key)) return false;
    this.set(key, true);
    return true;
  }
  remove(key) {
    this.map.delete(key);
    if (this.guest) return;
    // looking ahead, what is really there is only covered up
    try {
      if (this.ahead && !DEVICE.has(key)) localStorage.setItem(this.#address(key), 'null');
      else localStorage.removeItem(this.#address(key));
    } catch {
      /* nothing stored */
    }
  }
  /** Whose globe this is. True if it is somebody else's than the one expected, whose things are then put away. */
  belongs(id) {
    id ??= '';
    if (id === this.id) return false;
    const nameless = !this.id,
      brought = nameless ? [...this.map].filter(([key]) => !DEVICE.has(key)) : [];
    if (!this.guest)
      for (const [key] of brought)
        try {
          localStorage.removeItem(this.#address(key));
        } catch {
          /* nothing stored */
        }
    this.id = id;
    this.#load();
    for (const [key, value] of brought) if (!this.map.has(key)) this.set(key, value);
    return !nameless;
  }
  /** Forgets everything, also what another tab has stored since this one was opened. From then on nothing is written down here. */
  clear() {
    this.map.clear();
    if (this.guest) return;
    try {
      for (let i = localStorage.length; i--;) {
        const k = localStorage.key(i);
        if (k.startsWith(REAL) || k.startsWith(AHEAD)) localStorage.removeItem(k);
      }
    } catch {
      /* nothing stored */
    }
    this.guest = true; // the page is still open for a moment, and a last shake of the globe is not worth a trace
  }
  /** Record today's visit. Returns { count, streak, firstToday, days } where streak counts consecutive days in Calgary, ending today. */
  visit(clock) {
    const today = clock.dayKey(),
      v = { ...this.get('visits', { count: 0, streak: 0, last: null, days: 0 }) };
    const firstToday = v.last !== today;
    if (firstToday) {
      v.streak = v.last === clock.dayKey(clock.now() - 864e5) ? v.streak + 1 : 1; // no day in Calgary is longer or shorter than another
      v.days++;
      v.last = today;
    }
    v.count++;
    this.set('visits', v);
    return { ...v, firstToday };
  }
}
