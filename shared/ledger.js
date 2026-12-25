// The ledger of the globe: visitors, ballots, the New Year draw, links and brands, and every rule about them.
//
// It knows nothing of files, networks or clocks. The server keeps it in CSV files (server/store.js), the browser in local
// storage (src/store/local.js). So a ballot means the same in both homes.
//
// The rules of the vote
//   One ballot for each visitor. It can be changed as often as one likes until the year turns; it stays the same ballot.
//   Ballots are numbered in the order they came in. A number never changes: it says which lamp on the rim of the Dome this ballot has lit.
//   Until the year turns only the number of voters is told, afterwards the count of every choice.
//   When the year turns one voter is drawn at random (settle), once. Every voter is in the draw once, whatever they voted for and wherever they stand in the line.
//   The winner claims the prize with a contact address, and answers a small sum, as contests in Canada ask for.
// shared/draw.js says all of this in plain words to the visitors.
//
// Rows are plain objects with the column names of the files. Whoever keeps the ledger asks each table what has to be
// written: `added` rows can be appended, `stale` means the whole table has to be written again.
import { LIMITS } from './config.js';
import { checkFirstName, tidyName } from './names.js';
import { checkIdea, checkText, checkWhy, oneLine, tidyText } from './text.js';
import { USES, useById } from './uses.js';
import { screenWords } from './care.js';

/**
 * The tables, their columns in the order of the files, and what makes a row unique. `claims` holds what only the keeper may read. They are written one after
 * the other, in this order: what a winner has sent is there before a draw says so.
 */
export const TABLES = {
  visitors: { columns: ['id', 'created_at', 'first_name', 'tz', 'share_id', 'hat_check', 'letter_at'], key: (r) => r.id },
  ballots: {
    columns: ['number', 'cast_at', 'changed_at', 'visitor_id', 'first_name', 'use', 'idea', 'why', 'status', 'flag'],
    key: (r) => String(r.number),
  },
  claims: {
    columns: ['draw_id', 'sent_at', 'visitor_id', 'full_name', 'contact', 'inside', 'plaque', 'shown'],
    key: (r) => r.draw_id,
    secret: true,
  },
  draws: { columns: ['id', 'drawn_at', 'voters', 'visitor_id', 'first_name', 'status', 'shown'], key: (r) => r.id },
  links: { columns: ['visitor_id', 'friend_id', 'created_at'], key: (r) => `${r.visitor_id} ${r.friend_id}` },
  discoveries: { columns: ['visitor_id', 'egg_id', 'found_at'], key: (r) => `${r.visitor_id} ${r.egg_id}` },
  sessions: { columns: ['token_hash', 'visitor_id', 'created_at'], key: (r) => r.token_hash },
};
const SESSIONS_EACH = 20;

/**
 * The first words that are read have the long patterns of care.js compiled, for half a second in which nothing else moves. A server
 * calls this at the start, while nobody is waiting. Two texts, for the second time a pattern is used it is made fast.
 */
export const warmUp = () => {
  for (const text of ['Hockey', 'A dance hall']) screenWords(text);
};

/** Something the visitor should hear about. `status` is the HTTP status, `code` what programs look at, `message` what people read. */
export class Problem extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'Problem';
    this.status = status;
    this.code = code;
  }
}
const notFound = (what) => new Problem(404, 'not-found', `${what} could not be found.`);

const iso = (ms) => new Date(ms).toISOString();
const cell = (v) => String(v ?? '').trim();
const nameIn = (v) => tidyName(String(v ?? '').replace(/"/g, '')); // a quote that slipped into a file is no part of a name

/** A time zone this machine knows, else Calgary's. */
export function checkZone(tz) {
  if (typeof tz !== 'string' || tz.length > 64 || !/^[A-Za-z][\w+\-/]*$/.test(tz)) return HOME;
  if (zones.has(tz)) return tz;
  try {
    if (!new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions().timeZone) return HOME;
  } catch {
    return HOME;
  }
  if (zones.size < 1000) zones.add(tz); // asking is slow, and there are only some 600 zones
  return tz;
}
const HOME = 'America/Edmonton',
  zones = new Set();

const OWN_TIME = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/,
  DAY_ONE = Date.UTC(1899, 11, 30), // of spreadsheets, which count the days since then: 46388.25 is six in the morning of January 1, 2027
  TYPED_TIME =
    /^(?:(\d{4})-(\d\d?)-(\d\d?)|(\d\d?)([./])(\d\d?)[./](\d{4}))(?:[T, ]+(\d\d?):(\d\d)(?::(\d\d)(?:[.,]\d+)?)?\s*(?:([ap])\.?\s?m\.?)?)?\s*Z?$/i;
/**
 * Times come back from a spreadsheet in many shapes: 2026-12-31T23:59:30.000Z, 2026-12-31 23:59, 31.12.2026 23:59, 12/31/2026 11:59 PM.
 * All of them are UTC, as the files say, in whatever zone this machine lives.
 */
export function readTime(value, fallback) {
  const v = cell(value);
  if (!v) return fallback;
  if (OWN_TIME.test(v)) return Date.parse(v) ? v : fallback;
  const m = TYPED_TIME.exec(v);
  let ms = NaN;
  if (m) {
    const [day, month] = m[1] ? [m[3], m[2]] : m[5] === '.' || +m[4] > 12 ? [m[4], m[6]] : [m[6], m[4]],
      hour = m[11] ? (+m[8] % 12) + (/p/i.test(m[11]) ? 12 : 0) : +(m[8] ?? 0);
    ms = Date.UTC(+(m[1] ?? m[7]), month - 1, +day, hour, +(m[9] ?? 0), +(m[10] ?? 0));
    if (new Date(ms).getUTCDate() !== +day || hour > 23) ms = NaN; // the 31st of February
  } else if (/^\d{5}(?:[.,]\d+)?$/.test(v)) ms = DAY_ONE + Math.round(Number(v.replace(',', '.')) * 86400) * 1000;
  else if (/\b20\d\d\b/.test(v)) ms = Date.parse(/(?:Z|GMT|UTC|[+-]\d\d:?\d\d)$/i.test(v) ? v : `${v} UTC`);
  return ms > Date.UTC(2000, 0) && ms < Date.UTC(2100, 0) ? iso(ms) : fallback;
}
/** A choice as somebody may have typed it: its id or its title. '' if it is not on the ballot. */
const readUse = (value) => {
  const v = cell(value).toLowerCase();
  return USES.find((u) => u.id === v || u.title.toLowerCase() === v)?.id ?? '';
};
/** A ballot counts while its status is "active" and its choice stands on the ballot. The keeper takes one out by writing "void". */
const counts = (b) => b.status === 'active' && Object.hasOwn(useById, b.use);
const yes = (v) => /^(1|y|yes|true)$/i.test(cell(v));

class Table {
  constructor(name) {
    this.name = name;
    this.key = TABLES[name].key;
    this.rows = new Map();
    this.written();
  }
  /** To be called once the file holds what is here. */
  written() {
    this.added = [];
    this.dropped = [];
    this.stale = false;
  }
  get(key) {
    return this.rows.get(key);
  }
  add(row) {
    this.rows.set(this.key(row), row);
    this.added.push(row);
    return row;
  }
  drop(key) {
    if (this.rows.delete(key)) {
      this.stale = true;
      this.dropped.push(key);
    }
  }
  dropWhere(test) {
    for (const [key, row] of this.rows) if (test(row)) this.drop(key);
  }
}

/** The small sum a winner has to work out, always the same one for the same draw. */
export function skillTest(drawId) {
  let h = 2166136261;
  for (const c of String(drawId)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const a = 6 + (h % 4),
    b = 7 + ((h >>> 3) % 5),
    c = [19, 83, 88][(h >>> 7) % 3],
    d = 3 + ((h >>> 11) % 9);
  return { question: `(${a} × ${b}) + ${c} − ${d}`, answer: a * b + c - d };
}

export class Ledger {
  /**
   * now() -> ms.  changeover() -> ms, the instant at which the vote closes.
   * newId(kind) -> a fresh id for 'visitor', 'share' or 'draw'.  warn(text) hears about unreadable cells, never about people.
   */
  constructor({ now, changeover, newId, warn = () => {} }) {
    Object.assign(this, { now, changeover, newId, warn });
    for (const name of Object.keys(TABLES)) this[name] = new Table(name);
  }
  #ballotOf = new Map(); // visitor id -> their ballot
  #last = 0; //             the highest number a ballot has had

  get closed() {
    return this.now() >= this.changeover();
  }

  // ---------------------------------------------------------------- reading what was kept

  /** Takes in tables read from disk: { ballots: rows, ... }, all of them at the start, later those that changed. */
  load(tables) {
    if (tables.visitors) this.#takeVisitors(tables.visitors);
    for (const name of ['links', 'discoveries', 'sessions'])
      if (tables[name]) this.#take(name, tables[name], (raw) => TABLES[name].columns.slice(0, 2).every((c) => cell(raw[c])) && { ...raw });
    if (tables.ballots) this.#takeBallots(tables.ballots);
    if (tables.claims) this.#take('claims', tables.claims, (raw) => cell(raw.draw_id) && { ...raw, draw_id: cell(raw.draw_id) });
    if (tables.draws)
      this.#take('draws', tables.draws, (raw) => {
        const id = cell(raw.id),
          status = cell(raw.status).toLowerCase(),
          news = status !== 'claimed' && status !== 'passed' && this.claims.get(id); // the light went out before this file heard of it
        if (news) this.draws.stale = true;
        return (
          id && {
            ...raw,
            id,
            drawn_at: readTime(raw.drawn_at, iso(this.now())),
            voters: String(Number.parseInt(raw.voters, 10) || 0),
            visitor_id: cell(raw.visitor_id),
            first_name: nameIn(raw.first_name),
            // Only this very word passes a prize on. A slip of the pen must not bring a second draw.
            status: status === 'passed' ? 'passed' : status === 'claimed' || news ? 'claimed' : 'drawn',
            shown: yes((news || raw).shown) ? 'yes' : '',
          }
        );
      });
  }
  #take(name, rows, read) {
    const t = this[name];
    t.rows = new Map();
    t.written();
    for (const raw of rows) {
      const row = read(raw);
      if (row) t.rows.set(t.key(row), row);
    }
  }

  #takeVisitors(rows) {
    const t = this.visitors,
      before = t.rows;
    t.rows = new Map();
    t.written();
    for (const raw of rows) {
      const id = cell(raw.id),
        old = before.get(id);
      if (!id || t.rows.has(id)) {
        this.warn(`visitors: a row ${id ? 'repeats an id' : 'has no id'} and is ignored`);
        continue;
      }
      const row = {
        ...raw,
        id,
        first_name: nameIn(raw.first_name) || old?.first_name || 'Guest',
        created_at: readTime(raw.created_at, old?.created_at ?? iso(this.now())),
        tz: checkZone(cell(raw.tz)),
        share_id: cell(raw.share_id),
        hat_check: cell(raw.hat_check),
        letter_at: readTime(raw.letter_at, ''),
      };
      if (!row.share_id) {
        row.share_id = this.newId('share');
        t.stale = true;
      }
      t.rows.set(id, row);
    }
  }

  #takeBallots(rows) {
    const t = this.ballots,
      late = [];
    for (const { number } of t.added) this.#last = Math.min(this.#last, number - 1); // they were never written down, so their numbers are free again
    t.rows = new Map();
    t.written();
    this.#ballotOf.clear();
    for (const raw of rows) {
      const number = Math.max(0, Number.parseInt(raw.number, 10) || 0),
        visitor = cell(raw.visitor_id),
        use = readUse(raw.use),
        status = cell(raw.status).toLowerCase() || 'active',
        first = visitor ? this.#ballotOf.get(visitor) : null;
      if (first && first.number === number) {
        t.stale = true; // the same row twice
        continue;
      }
      const say = (text) => this.warn(`ballots: ${number ? `number ${number}` : 'a row without a number'} ${text}`);
      if (first) say(`is the second one of a visitor. Only number ${first.number} counts`);
      else if (!use) say('has a choice that is not on the ballot. It does not count until somebody puts that right');
      else if (status !== 'active' && status !== 'void') say('has a status that is neither "active" nor "void". It does not count');
      const cast = readTime(raw.cast_at, iso(this.now()));
      const row = {
        ...raw,
        number,
        cast_at: cast,
        changed_at: readTime(raw.changed_at, cast),
        visitor_id: visitor,
        first_name: nameIn(raw.first_name) || this.visitors.get(visitor)?.first_name || '',
        use: use || cell(raw.use),
        idea: tidyText(raw.idea),
        why: tidyText(raw.why),
        status: first ? 'void' : status,
        flag: cell(raw.flag).toLowerCase(),
      };
      if (first) t.stale = true;
      else if (visitor) this.#ballotOf.set(visitor, row);
      if (!number || t.rows.has(String(number))) late.push(row);
      else {
        t.rows.set(String(number), row);
        this.#last = Math.max(this.#last, number);
      }
    }
    for (const row of late) {
      row.number = ++this.#last;
      t.rows.set(String(row.number), row);
      t.stale = true;
      this.warn(`ballots: a row without a number of its own is number ${row.number} now`);
    }
  }

  // ---------------------------------------------------------------- visitors

  /** A new visitor. The three words of the hat check are hashed by the caller. Returns the row. */
  addVisitor({ firstName, tz, hatCheck = '' }) {
    const name = checkFirstName(firstName);
    if (!name.ok) throw new Problem(400, 'invalid-name', name.reason);
    return this.visitors.add({
      id: this.newId('visitor'),
      created_at: iso(this.now()),
      first_name: name.value,
      tz: checkZone(tz),
      share_id: this.newId('share'),
      hat_check: hatCheck,
      letter_at: '',
    });
  }
  #visitor(id) {
    const v = this.visitors.get(id);
    if (!v) throw new Problem(401, 'unauthorized', 'This globe no longer knows you.');
    return v;
  }
  #find(column, value) {
    if (value) for (const v of this.visitors.rows.values()) if (v[column] === value) return v;
    return null;
  }
  byShare(shareId) {
    return this.#find('share_id', shareId);
  }
  byHatCheck(hash) {
    return this.#find('hat_check', hash);
  }

  addSession(visitorId, tokenHash) {
    const mine = [...this.sessions.rows.values()].filter((s) => s.visitor_id === visitorId);
    for (const s of mine.slice(0, Math.max(0, mine.length - SESSIONS_EACH + 1))) this.sessions.drop(s.token_hash);
    this.sessions.add({ token_hash: tokenHash, visitor_id: visitorId, created_at: iso(this.now()) });
  }
  /** The visitor a token belongs to, or null. */
  bySession(tokenHash) {
    const s = this.sessions.get(tokenHash);
    return s && this.visitors.get(s.visitor_id) ? s.visitor_id : null;
  }

  /** Everything the globe tells a visitor about themselves. */
  me(visitorId) {
    const v = this.#visitor(visitorId),
      found = this.#brands(visitorId),
      friends = this.#friends(visitorId),
      ballot = this.#ballotOf.get(visitorId);
    return {
      visitor: {
        id: v.id,
        firstName: v.first_name,
        since: v.created_at,
        shareId: v.share_id,
        brandCount: Math.min(LIMITS.brands, found.length),
        friends: friends.size,
        friendsVoted: [...friends].filter((id) => this.#ballotOf.has(id)).length,
      },
      ballot: ballot ? ballotOut(ballot) : null,
      outcome: this.#outcome(v),
      discoveries: found.map((d) => ({ eggId: d.egg_id, foundAt: d.found_at })),
    };
  }

  /** Forgets a visitor: nothing about them stays, in any table. If they had been drawn, the prize goes back into the hat, and the next settle() draws again. */
  erase(visitorId) {
    this.#visitor(visitorId);
    this.ballots.dropWhere((b) => b.visitor_id === visitorId);
    this.#ballotOf.delete(visitorId);
    this.visitors.drop(visitorId);
    this.links.dropWhere((l) => l.visitor_id === visitorId || l.friend_id === visitorId);
    this.discoveries.dropWhere((d) => d.visitor_id === visitorId);
    this.sessions.dropWhere((s) => s.visitor_id === visitorId);
    this.claims.dropWhere((c) => c.visitor_id === visitorId);
    for (const d of this.draws.rows.values())
      if (d.visitor_id === visitorId) {
        Object.assign(d, { visitor_id: '', first_name: '', status: 'passed', shown: '' });
        this.draws.stale = true;
      }
  }

  // ---------------------------------------------------------------- the ballot

  /**
   * Casts a visitor's ballot, or changes it. The vote counts whatever the words beside it say; `flag` tells whether they sound like
   * trouble, and is given if somebody has read them already. `first()` is called before the first ballot of a visitor and may refuse it.
   */
  cast(visitorId, { use, idea = '', why = '' }, { first, flag = null } = {}) {
    const v = this.#visitor(visitorId);
    if (this.closed) throw new Problem(409, 'closed', 'The hat went round at midnight, so this ballot can no longer change.');
    if (typeof use !== 'string' || !Object.hasOwn(useById, use)) throw new Problem(400, 'invalid-use', 'That is not on the ballot.');
    const own = use === 'own' ? checkIdea(idea) : { ok: true, value: '' },
      line = checkWhy(why);
    if (!own.ok) throw new Problem(400, 'invalid-idea', own.reason);
    if (!line.ok) throw new Problem(400, 'invalid-why', line.reason);
    const words = { use, idea: own.value, why: line.value, flag: flag ?? screenWords(`${own.value}\n${line.value}`) },
      now = iso(this.now()),
      old = this.#ballotOf.get(visitorId);
    if (old) {
      if (Object.keys(words).some((k) => old[k] !== words[k])) {
        Object.assign(old, words, { changed_at: now });
        this.ballots.stale = true;
      }
      return ballotOut(old);
    }
    first?.();
    const row = this.ballots.add({
      number: ++this.#last,
      cast_at: now,
      changed_at: now,
      visitor_id: v.id,
      first_name: v.first_name,
      ...words,
      status: 'active',
    });
    this.#ballotOf.set(v.id, row);
    return ballotOut(row);
  }

  /** Votes for every choice, in the order of the ballot: [{ use, votes }]. Nobody but the keeper may see it before the year has turned. */
  count() {
    const votes = new Map(USES.map((u) => [u.id, 0]));
    for (const b of this.ballots.rows.values()) if (counts(b)) votes.set(b.use, votes.get(b.use) + 1);
    return [...votes].map(([use, n]) => ({ use, votes: n }));
  }
  #voters() {
    let n = 0;
    for (const b of this.ballots.rows.values()) if (counts(b)) n++;
    return n;
  }

  // ---------------------------------------------------------------- the draw

  /** The draw that stands: the last one that was not passed on. */
  get winner() {
    let last = null;
    for (const d of this.draws.rows.values()) if (d.status !== 'passed') last = d;
    return last;
  }
  /** The number on a visitor's ballot, or null. */
  numberOf(visitorId) {
    return this.#ballotOf.get(visitorId)?.number ?? null;
  }

  /**
   * The ballots in the hat: one for every visitor whose ballot counts. Ballots that belong to nobody (typed into the file by hand) are counted
   * but cannot win, and neither can somebody who has been drawn before.
   */
  #hat() {
    const before = new Set();
    for (const d of this.draws.rows.values()) before.add(d.visitor_id);
    return [...this.#ballotOf.values()].filter((b) => counts(b) && this.visitors.get(b.visitor_id) && !before.has(b.visitor_id));
  }

  /**
   * Draws the winner, once the vote has closed and unless there is one. `pick(n)` gives a whole number from 0 to n - 1, from a source nobody
   * can guess. Returns the new row, or null.
   */
  settle(pick) {
    if (!this.closed || this.winner) return null;
    const hat = this.#hat();
    if (!hat.length) return null;
    const drawn = hat[pick(hat.length)],
      v = this.visitors.get(drawn.visitor_id);
    // whoever has read already that it was somebody else gets a new letter
    if (v.letter_at) {
      v.letter_at = '';
      this.visitors.stale = true;
    }
    return this.draws.add({
      id: this.newId('draw'),
      drawn_at: iso(this.now()),
      voters: String(hat.length),
      visitor_id: v.id,
      first_name: v.first_name,
      status: 'drawn',
      shown: '',
    });
  }
  /**
   * For the keeper, when a winner does not answer: the prize goes back into the hat, and somebody else is drawn. What the first one has sent is
   * deleted. Returns the new row, or null if there was no draw or nobody else is in the hat: then everything stays as it is.
   */
  redraw(pick) {
    const before = this.winner;
    if (!this.closed || !before || !this.#hat().length) return null;
    Object.assign(before, { status: 'passed', shown: '' });
    this.draws.stale = true;
    this.claims.drop(before.id);
    return this.settle(pick);
  }

  /** What the New Year has brought: null until it has come. */
  #outcome(v) {
    if (!this.closed) return null;
    const draw = this.winner,
      won = draw?.visitor_id === v.id,
      claim = won ? this.claims.get(draw.id) : null;
    return {
      at: draw?.drawn_at ?? iso(this.changeover()),
      drawn: !!draw,
      voters: this.#voters(),
      results: this.count(),
      you: won ? 'won' : this.#ballotOf.has(v.id) ? 'voted' : 'missed',
      winner: draw?.shown ? { firstName: draw.first_name } : null,
      readAt: v.letter_at || null,
      claim: won
        ? {
            question: skillTest(draw.id).question,
            sentAt: claim?.sent_at || (draw.status === 'claimed' ? draw.drawn_at : null), // the keeper deletes a claim once the prize has gone out
            inside: claim?.inside ?? '',
            plaque: claim?.plaque ?? '',
            shown: !!draw.shown,
          }
        : null,
    };
  }

  /** The winner says where the prize shall go and what it shall look like. It can be sent again, to put something right. */
  claim(visitorId, { fullName, contact, inside, plaque, answer, shown = false }) {
    const v = this.#visitor(visitorId),
      draw = this.closed ? this.winner : null;
    if (!draw) throw new Problem(403, 'not-yours', 'Nobody has been drawn yet. The hat waits for New Year.');
    if (draw.visitor_id !== v.id) throw new Problem(403, 'not-yours', 'The globe in this draw belongs to somebody else.');
    const part = (raw, most, what) => {
      const t = checkText(raw, most, 'There is room for');
      if (!t.ok) throw new Problem(400, `invalid-${what}`, t.reason);
      return t.value;
    };
    const row = {
      draw_id: draw.id,
      sent_at: iso(this.now()),
      visitor_id: v.id,
      full_name: part(oneLine(fullName), LIMITS.fullName, 'full-name'),
      contact: part(oneLine(contact), LIMITS.contact, 'contact'),
      inside: part(inside, LIMITS.inside, 'inside'),
      plaque: part(oneLine(plaque), LIMITS.plaque, 'plaque') || v.first_name,
      shown: shown === true ? 'yes' : '',
    };
    if (!row.full_name) throw new Problem(400, 'invalid-full-name', 'Please tell us your full name.');
    if (!/^\S+@\S+\.\S+$/.test(row.contact) && (row.contact.match(/\d/g) ?? []).length < 7)
      throw new Problem(400, 'invalid-contact', 'Please leave an email address or a phone number, so we can reach you.');
    const said = typeof answer === 'number' || typeof answer === 'string' ? String(answer).replace(/\s/g, '') : '';
    if (!/^\d{1,6}$/.test(said) || Number(said) !== skillTest(draw.id).answer)
      throw new Problem(400, 'wrong-answer', 'Not quite. Have another look at the sum.');
    this.claims.drop(draw.id);
    this.claims.add(row);
    Object.assign(draw, { status: 'claimed', shown: row.shown });
    this.draws.stale = true;
    return this.#outcome(v);
  }

  /** The visitor has read the New Year letter. */
  letterRead(visitorId) {
    const v = this.#visitor(visitorId);
    if (!this.closed) throw notFound('This letter');
    if (!v.letter_at) {
      v.letter_at = iso(this.now());
      this.visitors.stale = true;
    }
  }

  // ---------------------------------------------------------------- friends, brands, the public side

  #friends(visitorId) {
    const out = new Set();
    for (const l of this.links.rows.values()) {
      if (l.visitor_id === visitorId) out.add(l.friend_id);
      else if (l.friend_id === visitorId) out.add(l.visitor_id);
    }
    return out;
  }
  #linked(a, b) {
    return !!(this.links.get(`${a} ${b}`) || this.links.get(`${b} ${a}`));
  }

  /** This visitor opened somebody's share link: from now on the two know each other. */
  link(visitorId, shareId) {
    this.#visitor(visitorId);
    const friend = this.byShare(shareId);
    if (!friend) throw notFound('This globe');
    if (friend.id !== visitorId && !this.#linked(visitorId, friend.id))
      this.links.add({ visitor_id: visitorId, friend_id: friend.id, created_at: iso(this.now()) });
  }

  #brands(visitorId) {
    return [...this.discoveries.rows.values()].filter((d) => d.visitor_id === visitorId);
  }
  /** A secret was found. Finding it twice changes nothing. */
  discover(visitorId, eggId) {
    this.#visitor(visitorId);
    if (typeof eggId !== 'string' || eggId.length > LIMITS.egg || !/^[a-z0-9]+(?:[-_.:][a-z0-9]+)*$/i.test(eggId))
      throw new Problem(400, 'invalid-egg', 'That is not the name of a secret.');
    if (this.discoveries.get(`${visitorId} ${eggId}`) || this.#brands(visitorId).length >= LIMITS.eggs) return;
    this.discoveries.add({ visitor_id: visitorId, egg_id: eggId, found_at: iso(this.now()) });
  }

  /** What anyone with a share link may know. Never what somebody voted for, only that they did. */
  globe(shareId) {
    const v = this.byShare(shareId);
    if (!v) throw notFound('This globe');
    return {
      firstName: v.first_name,
      since: v.created_at,
      brandCount: Math.min(LIMITS.brands, this.#brands(v.id).length),
      voted: this.#ballotOf.has(v.id),
    };
  }

  /** Numbers for the lamps on the rim and for the marquee. The results stay in the hat until the year turns. */
  stats() {
    const { closed, winner } = this;
    return {
      voterCount: this.#voters(),
      visitorCount: this.visitors.rows.size,
      closesAt: iso(this.changeover()),
      closed,
      results: closed ? this.count() : null,
      winner: closed && winner?.shown ? { firstName: winner.first_name } : null,
    };
  }
}

const ballotOut = (b) => ({
  number: b.number,
  use: b.use,
  idea: b.idea,
  why: b.why,
  flag: b.flag,
  castAt: b.cast_at,
  changedAt: b.changed_at,
});
