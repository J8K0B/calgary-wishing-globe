// The ledger of the globe, kept in CSV files. Every request goes through one queue: look at the files, do the work in
// memory, write what changed. So a hand edit shows at the next request, and no two writings ever cross.
import { stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Ledger, Problem, TABLES } from '../shared/ledger.js';
import { checkFirstName } from '../shared/names.js';
import { readCharmCode } from '../shared/words.js';
import { Unreadable } from './csv.js';
import { Files } from './files.js';
import { hashCharm, hashId, hashToken, newCharm, newId, newToken, readSalt, sameHash } from './secrets.js';

const DAY = 864e5,
  HOUR = 36e5,
  RESCUED = 'wishes.rescued',
  ERASED = 'erased';
/** The columns a file cannot do without; how a row that the globe has written begins; and the columns that say whose row it is. */
const NEEDS = {
  visitors: ['id'],
  wishes: ['id', 'text'],
  matches: ['kind', 'wish_a', 'wish_b'],
  links: ['visitor_id', 'friend_id'],
  discoveries: ['visitor_id', 'egg_id'],
  sessions: ['token_hash', 'visitor_id'],
};
const BY_VISITOR = /^"?v_[2-9b-z]{16}"?[,;\t]/,
  OPENS = {
    visitors: BY_VISITOR,
    wishes: /^"?w_[2-9b-z]{16}"?[,;\t]/,
    matches: /^"?(?:mutual|same|similar|subject)"?[,;\t]"?w_/,
    links: BY_VISITOR,
    discoveries: BY_VISITOR,
    sessions: /^"?'?[\w-]{43}"?[,;\t]"?v_/,
  };
const WHOSE = {
  visitors: ['id'],
  wishes: ['id', 'visitor_id'],
  links: ['visitor_id', 'friend_id'],
  discoveries: ['visitor_id'],
  sessions: ['visitor_id'],
};
const ABOUT = `The data of a Fuji Wishing Globe. The files are the source of truth: edit them, and the globe follows at the next visit.

wishes.csv       one row per wish: id, created_at, visitor_id, first_name, text, about_name, topics, status, flag
                 status: active, came_true or hidden. Write "hidden" to take a wish off the rack; its author still sees it.
                 flag: care (may be in a crisis) or threat. Flagged wishes match nobody. You can set or clear a flag.
                 A wish that names more than one person matches nobody either.
matches.csv      one row per match: kind (mutual, same, similar, subject), wish_a, wish_b, score, created_at, seen_a, seen_b
                 If a crowd makes the same wish, only the newest of its matches stand here. The globe still counts them all.
visitors.csv     id, created_at, first_name, tz, share_id, charm_hash, last_wish_on. Delete a row, and this visitor is gone.
                 If the newest rows vanish together, an old copy may have been saved over them, so they come back, once.
links.csv        visitor_id opened the share link of friend_id
discoveries.csv  the stamps in the stamp books: visitor_id, egg_id, found_at
sessions.csv     token_hash, visitor_id, created_at: browsers that are signed in
erased.csv       id_hash, erased_at: what visitors have deleted, so that no old copy of a file brings it back. The ids are
                 hashed; there is nothing to read here.
salt.txt         the salt of the hashes. If it is lost, every charm code and every signed-in browser stops working.

wishes.rescued.csv   appears when the newest wishes vanish from wishes.csv, as happens when a spreadsheet saves a copy it
                 opened an hour ago. If you want them back, copy the rows into wishes.csv. A week later, or when their
                 author leaves, they are deleted for good.
*.unreadable-*.csv   what the globe could not read: some rows, or a whole file. Mend it and copy it back. It is deleted a
                 week later, and what a visitor deletes in the meantime is taken out of it at once.

If a slip of the pen leaves a row unreadable, the globe goes on with all the others. If a whole file is unreadable when the
server starts, the globe stays closed and tells the log why. It opens by itself as soon as the file is mended.

All times are UTC. The files are UTF-8 with commas. If your spreadsheet garbles the letters, import the file as UTF-8
instead of opening it. A value that begins with = + - or @ is written with a ' in front, so that it cannot run as a formula.
"npm run rematch" compares every wish with every other again.
`;

/** What can still be read of visitors whose rows are torn: ids, share links and hashes have shapes of their own. */
function readTorn(text) {
  return text
    .split(/(?<![\w-])(?=v_[2-9b-z]{16}(?![\w-]))/)
    .filter((part) => /^v_[2-9b-z]{16}(?![\w-])/.test(part))
    .map((part) => {
      const cells = part.split(/[,;\t\r\n]/).map((c) => c.replace(/^["'\s]+|["\s]+$/g, '')),
        like = (shape) => cells.find((c) => shape.test(c)) ?? '',
        name = checkFirstName(cells[2]);
      return {
        id: cells[0],
        created_at: like(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
        first_name: name.ok ? name.value : '',
        tz: like(/^[A-Z][A-Za-z_]+\/[\w+\-/]+$/),
        share_id: like(/^[2-9b-z]{14}$/),
        charm_hash: like(/^[\w-]{43}$/),
        last_wish_on: like(/^\d{4}-\d\d-\d\d$/),
      };
    });
}

const byAge = (a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0);

export class Store {
  /** now() and changeover() give milliseconds. warn(text) goes to the log; it never contains anything about a person. */
  constructor({ dataDir, now, changeover, warn = console.warn, meaning = null, charmCost }) {
    this.dir = dataDir;
    this.warn = warn;
    this.charmCost = charmCost;
    const tables = Object.fromEntries(
      Object.entries(TABLES).map(([name, t]) => [name, { columns: t.columns, needs: NEEDS[name], opens: OPENS[name] }]),
    );
    Object.assign(tables.wishes, { wide: 'text', fits: (r) => /^\s*(active|came_true|hidden)\s*$/i.test(r.status) });
    tables[RESCUED] = { ...tables.wishes, columns: [...tables.wishes.columns, 'gone_at'], spare: true };
    tables[ERASED] = { columns: ['id_hash', 'erased_at'], needs: ['id_hash'], spare: true };
    tables.matches.spare = tables.sessions.spare = true; // matches are found again, and a browser signs in again with its charm code
    this.files = new Files(dataDir, tables, warn, now);
    this.now = now;
    this.ledger = new Ledger({ now, changeover, newId, warn });
    this.rescued = []; //     the rows of wishes.rescued.csv
    this.lost = []; //        rows on their way there
    this.erased = []; //      the rows of erased.csv: an old copy of a file must not bring back what visitors have deleted
    this.gone = new Set(); // their hashes
    this.asked = new Set(); // visitors who came back once after their rows had vanished
    this.queue = Promise.resolve();
    this.opened = null;
    this.closed = false;
    this.swept = -Infinity;
    this.meaning = meaning; // embeddings.js, if it is set up
  }

  /** Reads everything. Called by itself before the first request. */
  open() {
    return (this.opened ??= (async () => {
      await this.files.prepare();
      await this.#sweep();
      if (!(await stat(this.files.path('wishes')).catch(() => null)))
        await writeFile(join(this.dir, 'README.txt'), ABOUT, { flag: 'wx', mode: 0o600 }).catch(() => {}); // it is there, or cannot be written
      this.salt = await readSalt(this.dir);
      await this.#look({ trust: !!this.meaning });
      await this.#save();
      if (this.meaning) setImmediate(() => this.learn({ all: true }));
      this.broom ??= setInterval(() => this.run(() => {}).catch(() => {}), HOUR).unref(); // what has served its time goes, even if nobody comes
    })().catch((e) => {
      this.opened = null;
      throw e;
    }));
  }

  /** Runs `work(ledger)` alone. What it changed is on disk before the promise resolves. */
  run(work) {
    const turn = this.queue.then(async () => {
      if (this.closed) throw new Problem(503, 'closing', 'The globe is being wrapped up. Please come back in a moment.');
      await this.open();
      for (let i = 0; i < 6; i++) {
        await this.#look();
        const result = work(this.ledger);
        if (await this.#save()) {
          await this.#sweep();
          return result;
        }
        await this.#reread(); // somebody saved a file in this very moment: theirs first, then this work again
      }
      throw new Problem(503, 'busy', 'The keeper is writing in the book. Please try again in a moment.');
    });
    this.queue = turn.catch(() => {});
    return turn;
  }

  /** Takes in what has changed on disk. */
  async #look(options) {
    const {
      [RESCUED]: rescued,
      [ERASED]: erased,
      ...changed
    } = await this.files.changed().catch((e) => {
      throw e instanceof Unreadable
        ? new Problem(503, 'closed', 'The book of this globe has to be mended first. Nothing is lost. Please come back a little later.')
        : e;
    });
    const { ledger } = this,
      unsaved = new Set([...ledger.wishes.added, ...ledger.visitors.added]),
      kept = (name) => [...ledger[name].rows.values()].filter((row) => !unsaved.has(row));
    const before = changed.wishes && kept('wishes'),
      back = [];
    if (rescued) this.rescued = rescued;
    if (erased) {
      this.erased = erased;
      this.gone = new Set(erased.map((r) => r.id_hash));
    }
    for (const name of Object.keys(changed)) this.#hold(name, changed[name]);
    if (this.gone.size)
      for (const [name, columns] of Object.entries(WHOSE)) {
        const stay = changed[name]?.filter((row) => !columns.some((c) => this.#isGone(row[c])));
        if (stay && stay.length < changed[name].length) {
          changed[name] = stay;
          back.push(name);
        }
      }
    const again = changed.visitors ? this.#welcome(kept('visitors'), changed.visitors) : 0;
    ledger.load(changed, options);
    for (const name of back) {
      ledger[name].stale = true;
      this.warn(`${name}.csv: an old copy was saved. It held rows that visitors have deleted since, and they stay deleted`);
    }
    if (again) {
      ledger.visitors.stale = true;
      this.warn(
        `visitors.csv was edited, and the newest ${again === 1 ? 'visitor was' : `${again} visitors were`} missing. An old copy may have been saved over them, so they are back. If you meant to delete them, do it once more`,
      );
    }
    if (before && this.files.known.get('wishes').mark) this.#rescue(before); // no file at all: somebody starts afresh
  }

  /** Rows that cannot be read any more: what the globe knew of them goes on. At the start it knows nothing yet, but a visitor stays one. */
  #hold(name, rows) {
    const { pieces = [] } = this.files.known.get(name),
      t = this.ledger[name],
      here = new Set(rows.map(t.key));
    const hold = (row) => {
      if (!here.has(t.key(row))) {
        rows.push(row);
        here.add(t.key(row));
      }
    };
    for (const { text } of pieces) {
      for (const [key, row] of t.rows) if (key.split(' ').every((part) => text.includes(part))) hold(row);
      if (name === 'visitors') readTorn(text).forEach(hold);
    }
  }

  /** An old copy of visitors.csv lacks the newest visitors, all of them. Nobody is forgotten for that: the first time they come back. Returns how many. */
  #welcome(before, rows) {
    const here = new Set(rows.map((r) => String(r.id ?? '').trim()));
    before.sort(byAge);
    const last = before.findLastIndex((v) => here.has(v.id)),
      lost = last < 0 ? [] : before.slice(last + 1).filter((v) => !this.asked.has(v.id)); // nobody left at all: somebody starts afresh
    for (const v of lost) {
      rows.push(v);
      this.asked.add(v.id);
    }
    return lost.length;
  }

  /** An old copy lacks the newest wishes, all of them. They are put aside; a row that is taken out elsewhere is just deleted. */
  #rescue(before) {
    const { wishes } = this.ledger;
    before.sort(byAge);
    const lost = before.slice(before.findLastIndex((w) => wishes.get(w.id)) + 1),
      one = lost.length === 1;
    if (!lost.length) return;
    this.lost.push(...lost.map((w) => ({ ...w, gone_at: new Date(this.now()).toISOString() })));
    this.warn(
      `wishes.csv was edited, and the newest ${one ? 'wish is' : `${lost.length} wishes are`} missing now. If an old copy was saved over ${one ? 'it, it is' : 'them, they are'} in ${RESCUED}.csv`,
    );
  }

  /** Writes what the ledger has changed. False if a file changed on disk in the meantime. */
  async #save(also = false) {
    const changes = {},
      { ledger } = this,
      deleted = [...ledger.wishes.dropped, ...ledger.visitors.dropped];
    // first, so that a crash cannot leave a deletion half done
    if (deleted.length) {
      const at = new Date(this.now()).toISOString(),
        added = deleted.map((id) => ({ id_hash: hashId(this.salt, id), erased_at: at }));
      changes[ERASED] = { rows: [...this.erased, ...added], added };
    }
    for (const name of Object.keys(TABLES)) {
      const t = ledger[name];
      if (t.stale || (also && t.drift)) changes[name] = { rows: [...t.rows.values()] };
      else if (t.added.length) changes[name] = { rows: [...t.rows.values()], added: t.added };
    }
    const stays = [...this.rescued, ...this.lost].filter(
      (w) =>
        this.now() - Date.parse(w.gone_at) < 7 * DAY &&
        (!w.visitor_id || ledger.visitors.get(w.visitor_id)) &&
        !ledger.wishes.get(w.id) &&
        !this.#isGone(w.id) &&
        !deleted.includes(w.id),
    );
    if (stays.length < this.rescued.length || stays.some((w) => this.lost.includes(w))) changes[RESCUED] = { rows: stays };
    // the memory must not run ahead of the files
    try {
      if (!(await this.files.write(changes))) return false;
    } catch (e) {
      await this.#reread().catch(() => {});
      throw e;
    }
    for (const name of Object.keys(changes)) ledger[name]?.written();
    this.rescued = stays;
    this.lost = [];
    if (deleted.length) {
      this.erased = changes[ERASED].rows;
      for (const r of changes[ERASED].added) this.gone.add(r.id_hash);
    }
    if (changes[RESCUED] && !stays.length) await this.files.drop(RESCUED);
    if (deleted.length || this.files.news)
      await this.files
        .forget((id) => this.#isGone(id), { blind: deleted.length > 0 })
        .catch((e) => this.warn(`what was put aside could not be searched: ${e.code || e.message}`));
    return true;
  }
  #isGone(id) {
    const v = String(id ?? '').trim();
    return v !== '' && this.gone.size > 0 && this.gone.has(hashId(this.salt, v));
  }
  /** At the start, and then once an hour. */
  async #sweep() {
    if (this.now() - this.swept < HOUR) return;
    this.swept = this.now();
    await this.files.sweep().catch((e) => this.warn(`the data folder could not be swept: ${e.code || e.message}`));
  }
  async #reread() {
    this.files.known.clear();
    await this.#look();
  }

  /** Lets the queue run dry. */
  async close() {
    if (this.closed) return;
    await this.queue;
    this.closed = true;
    clearInterval(this.broom);
    if (this.opened) await this.#save(true).catch((e) => this.warn(`the files could not be written: ${e.code || e.message}`));
  }

  /** Compares by meaning whatever the embeddings service has not seen yet. In its own time: no visitor waits for it. */
  learn({ all = false } = {}) {
    if (!this.meaning) return Promise.resolve(false);
    const turn = (this.learning ?? Promise.resolve())
      .then(async () => {
        const wishes = await this.run((l) => l.forMeaning()),
          pairs = await this.meaning.compare(wishes, { all });
        if (!pairs || (!all && !pairs.length)) return false;
        await this.run((l) => l.alike(pairs, { all }));
        return true;
      })
      .catch((e) => {
        if (!this.closed) this.warn(`comparing by meaning failed: ${e.message}`);
        return false;
      });
    this.learning = turn;
    return turn;
  }

  // ---------------------------------------------------------------- the parts that need secrets

  async register({ firstName, tz }) {
    const name = checkFirstName(firstName);
    if (!name.ok) throw new Problem(400, 'invalid-name', name.reason); // before the slow hash
    await this.open();
    const token = newToken();
    for (;;) {
      const charmCode = newCharm(),
        charmHash = await hashCharm(this.salt, charmCode, this.charmCost);
      const out = await this.run((l) => {
        if (l.byCharm(charmHash)) return null; // one chance in a thousand million: draw again
        const v = l.addVisitor({ firstName: name.value, tz, charmHash });
        l.addSession(v.id, hashToken(this.salt, token));
        return { visitorId: v.id, token, charmCode, shareId: v.share_id };
      });
      if (out) return out;
    }
  }

  /** `guess()` is called when the turn of this guess has come, and may refuse it. */
  async signIn(typed, guess) {
    await this.open();
    const code = readCharmCode(typed),
      hash = await hashCharm(this.salt, code || 'nothing', this.charmCost, guess ?? (() => {})); // the same time for every answer
    const token = newToken();
    return this.run((l) => {
      const v = code ? l.byCharm(hash) : null;
      if (!v || !sameHash(v.charm_hash, hash)) throw new Problem(404, 'not-found', 'No globe answers to these words.');
      l.addSession(v.id, hashToken(this.salt, token));
      return { visitorId: v.id, token };
    });
  }

  /** The visitor a token belongs to. */
  visitorOf(ledger, token) {
    const hash = token ? hashToken(this.salt, token) : '',
      id = hash && ledger.bySession(hash);
    if (!id || !sameHash(ledger.sessions.get(hash).token_hash, hash))
      throw new Problem(401, 'unauthorized', 'This globe does not know you yet.');
    return id;
  }
}
