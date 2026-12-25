// What the stores remember in this browser. If its storage is blocked or full, they remember for as long as the tab lives.
const SESSION = 'dome:session'; //         { api: {...}, local: {...} }: who is signed in, in each home
export const GLOBE = 'dome:globe'; //      the tables of a LocalStore

/** What went wrong, for the interface: 'invalid-name' 'invalid-use' 'invalid-idea' 'closed' 'wrong-answer' 'not-found' 'rate-limited' 'offline' 'unauthorized' ... */
export class StoreError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'StoreError';
    this.code = code;
  }
}

function browserStorage() {
  // full storage can still be read
  try {
    const s = globalThis.localStorage;
    s.setItem('dome:try', '1');
    s.removeItem('dome:try');
    return s;
  } catch {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }
}

export class Keep {
  /** storage: like localStorage. null: nothing outlives the tab, which is what a guest wants. */
  constructor(storage = browserStorage()) {
    this.storage = storage;
    this.here = new Map();
  }
  get(key) {
    if (this.here.has(key)) return this.here.get(key);
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  /** False if it could only be kept for this tab. */
  set(key, text) {
    try {
      if (this.storage) {
        this.storage.setItem(key, text);
        this.here.delete(key);
        return true;
      }
    } catch {
      /* full, or forbidden */
    }
    this.here.set(key, text);
    return false;
  }
  remove(key) {
    this.here.delete(key);
    try {
      this.storage?.removeItem(key);
    } catch {
      /* it was not there */
    }
  }

  // unreadable: start again
  #sessions() {
    try {
      const all = JSON.parse(this.get(SESSION));
      return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    } catch {
      return {};
    }
  }
  session(home) {
    return this.#sessions()[home] ?? null;
  }
  setSession(home, session) {
    const all = this.#sessions();
    if (session) all[home] = session;
    else delete all[home];
    if (Object.keys(all).length) this.set(SESSION, JSON.stringify(all));
    else this.remove(SESSION);
  }
}
