// The ledger of the globe: visitors, ballots, the New Year draw, links and brands, and every rule about them.
//
// It knows nothing of files, networks or clocks. The server keeps it in CSV files (server/store.js), the browser in local
// storage (src/store/local.js). So a ballot means the same in both homes.
//
// The rules of the vote
//   One ballot for each visitor. It can be changed as often as one likes until the year turns; it stays the same ballot.
//   Ballots are numbered in the order they came in. A number never changes: it says which lamp on the rim of the Dome this ballot has lit.
//   Until the year turns only the number of voters is told, afterwards the count of every choice.
//   When the year turns one voter is drawn at random (settle). Every voter is in the draw once, whatever they voted for and wherever they stand in the line.
//   The winner claims the prize with a contact address, and answers a small sum, as contests in Canada ask for.
//
// Rows are plain objects with the column names of the files. Whoever keeps the ledger asks each table what has to be
// written: `added` rows can be appended, `stale` means the whole table has to be written again.
import { LIMITS } from './config.js';
import { checkFirstName, tidyName } from './names.js';
import { checkIdea, checkText, checkWhy, tidyText } from './text.js';
import { USES, useById } from './uses.js';
import { screenWords } from './care.js';

/** The tables, their columns in the order of the files, and what makes a row unique. `claims` holds what only the keeper may read. */
export const TABLES = {
  visitors: { columns: ['id', 'created_at', 'first_name', 'tz', 'share_id', 'hat_check', 'letter_at'], key: (r) => r.id },
  ballots: {
    columns: ['number', 'cast_at', 'changed_at', 'visitor_id', 'first_name', 'use', 'idea', 'why', 'status', 'flag'],
    key: (r) => String(r.number),
  },
  draws: { columns: ['id', 'drawn_at', 'voters', 'visitor_id', 'first_name', 'status', 'shown'], key: (r) => r.id },
  claims: {
    columns: ['draw_id', 'sent_at', 'visitor_id', 'full_name', 'contact', 'inside', 'plaque', 'shown'],
    key: (r) => r.draw_id,
    secret: true,
  },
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

/** Times come back from a spreadsheet in many shapes: 2026-12-31T23:59:30.000Z, 2026-12-31 23:59, 31.12.2026 23:59, 12/31/2026. */
function readTime(value, fallback) {
  const v = cell(value);
  if (!v) return fallback;
  const d = v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:,?\s+(\d{1,2}:\d{2}(?::\d{2})?))?$/);
  let ms = d ? NaN : Date.parse(v);
  if (d) {
    const [day, month] = v.includes('.') || +d[1] > 12 ? [d[1], d[2]] : [d[2], d[1]];
    ms = Date.parse(`${d[3]}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T${(d[4] || '00:00').padStart(5, '0')}`);
  }
  return Number.isFinite(ms) ? (/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v) ? v : iso(ms)) : fallback;
}
/** A choice as somebody may have typed it: its id or its title. '' if it is not on the ballot. */
const readUse = (value) => {
  const v = cell(value).toLowerCase();
  return USES.find((u) => u.id === v || u.title.toLowerCase() === v)?.id ?? '';
};
/** A ballot counts unless the keeper has written something else into its status, "void" for instance. */
const counts = (b) => b.status === 'active';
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
    if (tables.draws)
      this.#take('draws', tables.draws, (raw) => {
        const id = cell(raw.id),
          status = cell(raw.status).toLowerCase();
        return (
          id && {
            ...raw,
            id,
            drawn_at: readTime(raw.drawn_at, iso(this.now())),
            voters: String(Number.parseInt(raw.voters, 10) || 0),
            visitor_id: cell(raw.visitor_id),
            first_name: nameIn(raw.first_name),
            status: ['drawn', 'claimed'].includes(status) ? status : 'passed',
            shown: yes(raw.shown) ? 'yes' : '',
          }
        );
      });
    if (tables.claims) this.#take('claims', tables.claims, (raw) => cell(raw.draw_id) && { ...raw, draw_id: cell(raw.draw_id) });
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
    t.rows = new Map();
    t.written();
    this.#ballotOf.clear();
    for (const raw of rows) {
      const number = Number.parseInt(raw.number, 10) || 0,
        visitor = cell(raw.visitor_id),
        use = readUse(raw.use),
        status = cell(raw.status).toLowerCase();
      if (!use) this.warn(`ballots: the choice of number ${number || '?'} is not on the ballot, so it does not count`);
      if (visitor && this.#ballotOf.has(visitor)) {
        this.warn(`ballots: number ${number || '?'} is the second one of a visitor and is ignored`);
        t.stale = true;
        continue;
      }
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
        status: use && (status === '' || status === 'active') ? 'active' : 'void',
        flag: cell(raw.flag).toLowerCase(),
      };
      if (visitor) this.#ballotOf.set(visitor, row);
      if (number < 1 || t.rows.has(String(number))) late.push(row);
      else {
        t.rows.set(String(number), row);
        this.#last = Math.max(this.#last, number);
      }
    }
    for (const row of late) {
      row.number = ++this.#last;
      t.rows.set(String(row.number), row);
      t.stale = true;
      this.warn('ballots: a row without a number of its own gets a new one');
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
      stamps = this.#stamps(visitorId),
      friends = this.#friends(visitorId),
      ballot = this.#ballotOf.get(visitorId);
    return {
      visitor: {
        id: v.id,
        firstName: v.first_name,
        since: v.created_at,
        shareId: v.share_id,
        stampCount: Math.min(LIMITS.stamps, stamps.length),
        friends: friends.size,
        friendsVoted: [...friends].filter((id) => this.#ballotOf.has(id)).length,
      },
      ballot: ballot ? ballotOut(ballot) : null,
      outcome: this.#outcome(v),
      discoveries: stamps.map((d) => ({ eggId: d.egg_id, foundAt: d.found_at })),
    };
  }

  /** Forgets a visitor: nothing about them stays, in any table. If they were the winner, the next settle() draws again. */
  erase(visitorId) {
    this.#visitor(visitorId);
    const ballot = this.#ballotOf.get(visitorId);
    if (ballot) this.ballots.drop(String(ballot.number));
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

  /**
   * Draws the winner, once the year has turned and unless there is one. `pick(n)` gives a whole number from 0 to n - 1, from a source nobody
   * can guess. Every visitor whose ballot counts is in the hat once; ballots that belong to nobody (typed into the file by hand) are counted but
   * cannot win, and neither can somebody whose prize was passed on. Returns the new row, or null.
   */
  settle(pick) {
    if (!this.closed || this.winner) return null;
    const passed = new Set([...this.draws.rows.values()].map((d) => d.visitor_id)),
      hat = [...this.ballots.rows.values()].filter((b) => counts(b) && this.visitors.get(b.visitor_id) && !passed.has(b.visitor_id));
    if (!hat.length) return null;
    const { visitor_id, first_name } = hat[pick(hat.length)];
    return this.draws.add({
      id: this.newId('draw'),
      drawn_at: iso(this.now()),
      voters: String(hat.length),
      visitor_id,
      first_name,
      status: 'drawn',
      shown: '',
    });
  }
  /** For the keeper, when a winner cannot be reached: the prize goes back into the hat, and somebody else is drawn. */
  redraw(pick) {
    const before = this.winner;
    if (before) {
      before.status = 'passed';
      before.shown = '';
      this.draws.stale = true;
    }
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
            sentAt: claim?.sent_at ?? null,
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
    if (draw?.visitor_id !== v.id) throw new Problem(403, 'not-yours', 'The globe in this draw belongs to somebody else.');
    const part = (raw, most, what) => {
      const t = checkText(String(raw ?? ''), most, 'There is room for');
      if (!t.ok) throw new Problem(400, `invalid-${what}`, t.reason);
      return t.value;
    };
    const row = {
      draw_id: draw.id,
      sent_at: iso(this.now()),
      visitor_id: v.id,
      full_name: part(fullName, LIMITS.fullName, 'full-name'),
      contact: part(contact, LIMITS.contact, 'contact'),
      inside: part(inside, LIMITS.inside, 'inside'),
      plaque: part(plaque, LIMITS.plaque, 'plaque') || v.first_name,
      shown: shown === true ? 'yes' : '',
    };
    if (!row.full_name) throw new Problem(400, 'invalid-full-name', 'Please tell us your full name.');
    if (!/^\S+@\S+\.\S+$/.test(row.contact) && (row.contact.match(/\d/g) ?? []).length < 7)
      throw new Problem(400, 'invalid-contact', 'Please leave an email address or a phone number, so we can reach you.');
    if (Number(cell(answer).replace(/\s/g, '')) !== skillTest(draw.id).answer || !cell(answer))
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

  #stamps(visitorId) {
    return [...this.discoveries.rows.values()].filter((d) => d.visitor_id === visitorId);
  }
  /** A secret was found. Finding it twice changes nothing. */
  discover(visitorId, eggId) {
    this.#visitor(visitorId);
    if (typeof eggId !== 'string' || eggId.length > LIMITS.egg || !/^[a-z0-9]+(?:[-_.:][a-z0-9]+)*$/i.test(eggId))
      throw new Problem(400, 'invalid-egg', 'That is not the name of a secret.');
    if (this.discoveries.get(`${visitorId} ${eggId}`) || this.#stamps(visitorId).length >= LIMITS.eggs) return;
    this.discoveries.add({ visitor_id: visitorId, egg_id: eggId, found_at: iso(this.now()) });
  }

  /** What anyone with a share link may know. Never what somebody voted for, only that they did. */
  globe(shareId) {
    const v = this.byShare(shareId);
    if (!v) throw notFound('This globe');
    return {
      firstName: v.first_name,
      since: v.created_at,
      stampCount: Math.min(LIMITS.stamps, this.#stamps(v.id).length),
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
