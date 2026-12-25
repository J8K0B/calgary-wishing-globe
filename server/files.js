// The CSV files of one folder: reading them when they change, adding rows, replacing them safely.
//
// The files are the source of truth and people edit them, with editors and spreadsheets that do as they please. So:
//   - before anything is read or written, the files on disk are looked at; one that changed is read again
//   - new rows are appended; any other change writes a temporary file and renames it over the old one
//   - columns stay in the order the file has, with the columns somebody added, its line ends and its separator
//   - a row that cannot be read costs its neighbours nothing. It is never overwritten: before the next writing it is put aside
//   - neither is a file that cannot be read at all: the last good state goes on, and before the next writing the file is moved
//     aside. If there is no good state yet, at the start, the globe stays closed until somebody has mended the file
//   - what was put aside is deleted after a week, and what a visitor has deleted is taken out of it at once
// One queue for everything lives in store.js. The lock below is for the tools, which may run beside the server.
import { randomInt } from 'node:crypto';
import { constants } from 'node:fs';
import { chmod, link, open, mkdir, readFile, readdir, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { Unreadable, fresh, readCsv, writeCsv, writeRows } from './csv.js';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const busy = (e) => ['EPERM', 'EACCES', 'EBUSY'].includes(e.code),
  missing = (e) => {
    if (e.code !== 'ENOENT') throw e;
  };
const WEEK = 7 * 864e5,
  ASIDE = /^(.+)\.unreadable-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)(?:-\d+)?\.csv$/;

/** Text of a file in the encodings spreadsheets save: UTF-8, UTF-16 with its mark, or the old Western one. */
function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes), utf8: false };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes), utf8: false };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes), utf8: true };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), utf8: false };
  }
}

// Who holds a lock: which machine, which process, and since when it runs, for in a container every server has the same number.
const ME = [hostname(), process.pid, Math.round(performance.timeOrigin)].join(' ');
/** Has the holder of a lock died? Of another machine nobody can say. */
function isDead(holder) {
  const [host, pid, since] = holder.split(' ');
  if (!since || host !== hostname() || holder === ME) return false;
  if (Number(pid) === process.pid) return true;
  try {
    process.kill(Number(pid), 0);
    return false;
  } catch (e) {
    return e.code === 'ESRCH';
  }
}

export class Files {
  /**
   * tables: { name: { columns, needs, wide, fits, opens, spare, secret } }, each in <dir>/<name>.csv; the globe can start without a
   * `spare` one that cannot be read, and nobody but the keeper may read a `secret` one. now() -> ms, for the date on what is put aside.
   * A `reader` leaves nothing in the folder, not even a lock.
   */
  constructor(dir, tables, { warn = console.warn, now = Date.now, reader = false } = {}) {
    Object.assign(this, { dir, tables, warn, now, reader });
    this.known = new Map(); // name -> { mark, shape, broken, pieces }: what the file looked like when it was last read or written
    this.shut = null; //       name -> mark, for the files that keep the globe closed
    this.news = false; //      something was put aside since the last forget()
  }

  async #mark(name) {
    try {
      const s = await stat(this.path(name), { bigint: true });
      return `${s.ino} ${s.size} ${s.mtimeNs}`;
    } catch (e) {
      missing(e);
      return '';
    }
  }
  path(name) {
    return join(this.dir, `${name}.csv`);
  }
  /** A program that has saved a secret file may have given it the rights of any other. */
  async #hide(name) {
    if (this.reader) return;
    const s = await stat(this.path(name)).catch(() => null);
    if (s && s.mode & 0o077)
      await chmod(this.path(name), 0o600).catch((e) => this.warn(`${name}.csv can be read by others on this machine: ${e.code}`));
  }

  /**
   * The tables whose files changed since the last look, as { name: rows }. A file that is not there is an empty table. What
   * could not be read among the rows stands in known.get(name).pieces. Throws Unreadable while the globe has to stay closed.
   */
  async changed() {
    if (this.shut) for (const [name, mark] of this.shut) if ((await this.#mark(name)) === mark) throw new Unreadable(name); // still as it was: no need to read it all again
    this.shut = null;
    const same = await Promise.all(
      Object.keys(this.tables).map(async (name) => this.known.has(name) && (await this.#mark(name)) === this.known.get(name).mark),
    );
    if (same.every(Boolean)) return {};
    // Another process may be writing just now, and what it writes belongs together: a draw stands in two files. A folder that cannot be locked can still be read.
    const unlock = this.reader ? null : await this.#lock().catch(() => null);
    try {
      return await this.#read();
    } finally {
      await unlock?.();
    }
  }
  async #read() {
    const out = {},
      shut = new Map();
    await Promise.all(
      Object.keys(this.tables).map(async (name) => {
        let mark = await this.#mark(name);
        const before = this.known.get(name),
          table = this.tables[name];
        if (before && before.mark === mark) return;
        // somebody is saving: let them finish
        if (before)
          for (let i = 0; i < 20; i++) {
            await pause(15);
            const now = await this.#mark(name);
            if (now === mark && now) break;
            if (now === mark && i > 3) break;
            mark = now;
          }
        if (!mark) {
          if (before?.mark) this.warn(`${name}.csv is gone; the globe goes on without its rows`);
          this.known.set(name, { mark, shape: fresh(table.columns) });
          out[name] = [];
          return;
        }
        try {
          if (table.secret) await this.#hide(name);
          const { text, utf8 } = decode(await readFile(this.path(name)));
          const { rows, slip, broken: pieces, ...shape } = readCsv(text, table);
          if (slip) this.warn(`${name}.csv: ${slip}. It was read as part of the text`);
          if (pieces.length)
            this.warn(
              `${name}.csv: ${pieces.map((p) => p.why).join(', and ')}. What stands there cannot be read, all other rows can. Mend it in the file, before the globe writes there next: then it is put aside`,
            );
          for (const c of table.columns)
            if (!shape.columns.includes(c)) {
              shape.columns.push(c);
              shape.rewrite = true;
            }
          if (!utf8) shape.rewrite = true; // appended rows would be in another encoding than the rest
          this.known.set(name, { mark, shape, pieces });
          out[name] = rows;
        } catch (e) {
          if (!(e instanceof Unreadable)) throw e;
          if (!before && !table.spare) {
            shut.set(name, mark);
            this.warn(
              `${name}.csv cannot be read: ${e.message}. The globe stays closed, so that nobody is forgotten, and opens by itself as soon as the file is mended`,
            );
            return;
          }
          this.warn(
            `${name}.csv cannot be read: ${e.message}. ${before ? 'The globe goes on with what it knew' : 'The globe starts without it'}. Mend the file, before the globe writes there next: then it is put aside`,
          );
          this.known.set(name, { mark, shape: before?.shape ?? fresh(table.columns), broken: true });
          if (!before) out[name] = [];
        }
      }),
    );
    if (shut.size) {
      this.shut = shut;
      this.known.clear();
      throw new Unreadable([...shut.keys()].join(', '));
    }
    return out;
  }

  /**
   * Writes tables, in this order: { name: { rows, added } }. With `added`, only those rows are new and can be appended.
   * Returns false, having written nothing, if one of these files or of those in `beside` changed since it was last read: then read them first
   * and try again. `beside` names the tables the change was derived from: a draw from the ballots, for instance.
   */
  async write(changes, beside = []) {
    const names = Object.keys(changes);
    if (!names.length) return true;
    return this.#alone(async () => {
      for (const name of new Set([...names, ...beside])) if ((await this.#mark(name)) !== this.known.get(name)?.mark) return false;
      for (const name of names) await this.#writeOne(name, changes[name]);
      return true;
    });
  }

  async #writeOne(name, { rows, added }) {
    const file = this.known.get(name),
      { shape } = file,
      path = this.path(name),
      { secret } = this.tables[name];
    if (file.broken) await this.#moveAside(name);
    else if (file.pieces?.length) await this.#putAside(name, file);
    if (added && file.mark && !file.broken && !file.pieces?.length && !shape.rewrite) {
      const h = await open(path, constants.O_WRONLY | constants.O_APPEND),
        { size } = await h.stat();
      // half a row is worse than none
      try {
        await h.writeFile((shape.ended ? '' : shape.eol) + writeRows(added, shape));
        await h.sync();
        shape.ended = true;
      } catch (e) {
        await h.truncate(size).catch(() => {});
        throw e;
      } finally {
        await h.close();
      }
    } else {
      const target = await realpath(path).catch(() => path),
        temp = `${target}.${process.pid}.tmp`;
      const mode = secret ? 0o600 : Number((await stat(target).catch(() => null))?.mode ?? 0o600) & 0o777; // new files are for the keeper only; a file keeps the rights it was given
      try {
        const h = await open(temp, 'w', mode);
        try {
          await h.writeFile(writeCsv(rows, shape));
          await h.sync();
          await h.chmod(mode);
        } finally {
          await h.close();
        }
        // a spreadsheet on Windows may hold it for a moment
        for (let i = 0; ; i++)
          try {
            await rename(temp, target);
            break;
          } catch (e) {
            if (!busy(e) || i === 8) throw e;
            await pause(60);
          }
      } catch (e) {
        await unlink(temp).catch(() => {});
        throw e;
      }
      shape.ended = true;
      delete shape.rewrite;
    }
    file.broken = false;
    file.pieces = [];
    file.mark = await this.#mark(name);
  }

  // ---------------------------------------------------------------- what was put aside

  /** A free name for what cannot be read: ballots.unreadable-20261231-235930.csv */
  async #aside(name) {
    const when = new Date(this.now()).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
    let to = join(this.dir, `${name}.unreadable-${when}.csv`);
    for (let i = 2; await stat(to).catch(() => null); i++) to = join(this.dir, `${name}.unreadable-${when}-${i}.csv`);
    this.news = true;
    return to;
  }
  async #moveAside(name) {
    const to = await this.#aside(name);
    await rename(this.path(name), to).catch(missing);
    this.warn(`the unreadable ${name}.csv is kept as ${to} for a week`);
  }
  /** Only the rows that could not be read, under the header they stood under. */
  async #putAside(name, { shape, pieces }) {
    const to = await this.#aside(name);
    await writeFile(to, [shape.columns.join(shape.comma), ...pieces.map((p) => p.text), ''].join(shape.eol), { flag: 'wx', mode: 0o600 });
    this.warn(`what could not be read in ${name}.csv is kept in ${to} for a week. Once mended, the rows can be copied back`);
  }
  async #copies() {
    const out = [];
    for (const f of await readdir(this.dir)) {
      const m = ASIDE.exec(f);
      if (m) out.push({ name: m[1], path: join(this.dir, f), at: Date.parse(`${m.slice(2, 5).join('-')}T${m.slice(5, 8).join(':')}Z`) });
    }
    return out;
  }

  /** Deletes what has served its time: what was put aside more than a week ago, and copies that a crash has left half written. */
  sweep() {
    return this.#alone(async () => {
      // whoever writes holds the lock, so a half written copy that lies here now is a leftover
      for (const { path, at } of await this.#copies()) if (this.now() - at >= WEEK) await unlink(path).catch(missing);
      for (const f of await readdir(this.dir))
        if (/^\.lock-\d+-\d+$/.test(f)) {
          const s = await stat(join(this.dir, f)).catch(() => null); // a young one may be on its way back
          if (s && Date.now() - s.mtimeMs > 60000) await unlink(join(this.dir, f)).catch(missing);
        }
      for (const name of Object.keys(this.tables)) {
        const target = await realpath(this.path(name)).catch(() => this.path(name)),
          start = `${basename(target)}.`; // the file itself may lie elsewhere
        for (const f of await readdir(dirname(target)).catch(() => []))
          if (f.startsWith(start) && /^\d+\.tmp$/.test(f.slice(start.length))) await unlink(join(dirname(target), f)).catch(missing);
      }
    });
  }

  /**
   * Takes what visitors have deleted out of everything that was put aside: the rows with an id of which isGone(id) is true.
   * If the rows cannot be told apart, the whole copy goes. So does one that is not even text, if `blind`: nobody can say who
   * stands in it.
   */
  forget(isGone, { blind = false } = {}) {
    this.news = false;
    return this.#alone(async () => {
      for (const { name, path } of await this.#copies()) {
        const { text } = decode(await readFile(path)),
          { opens } = this.tables[name] ?? {},
          begins = (line) => !!opens?.test(line),
          rows = [];
        if (text.includes('\0')) {
          if (blind) await unlink(path).catch(missing);
          continue;
        }
        for (const line of text.split(/(?<=\n)/))
          if (!rows.length || begins(line)) rows.push(line);
          else rows[rows.length - 1] += line; // what a winner has written can have several lines
        const gone = rows.filter((r) => r.match(/v_[2-9b-z]{16}/g)?.some(isGone));
        if (!gone.length) continue;
        if (gone.every(begins) && gone.length < rows.length - 1) await writeFile(path, rows.filter((r) => !gone.includes(r)).join(''));
        else await unlink(path).catch(missing);
      }
    });
  }

  // ---------------------------------------------------------------- the lock

  async #alone(work) {
    const unlock = await this.#lock();
    try {
      return await work();
    } finally {
      await unlock();
    }
  }
  /** Held only while writing, for some milliseconds. A lock whose holder died is taken away; if nobody can say, after ten seconds. */
  async #lock() {
    const path = join(this.dir, '.lock');
    for (let i = 0; ; i++) {
      try {
        await writeFile(path, ME, { flag: 'wx', mode: 0o600 });
        return () => unlink(path).catch(() => {});
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        const s = await stat(path, { bigint: true }).catch(() => null),
          dead = s && isDead(await readFile(path, 'utf8').catch(() => ''));
        if (s && (dead || Date.now() - Number(s.mtimeMs) > 10000)) await this.#clear(path, s);
        else await pause(10 + Math.min(i, 9) * 5);
      }
    }
  }
  /** Takes an old lock away. Others may be at it too, and one of them may hold a new one by now: that one goes back where it was. */
  async #clear(path, old) {
    const mine = `${path}-${process.pid}-${randomInt(2 ** 40)}`;
    if (
      !(await rename(path, mine).then(
        () => true,
        () => false,
      ))
    )
      return;
    const s = await stat(mine, { bigint: true }).catch(() => null);
    if (s && (s.ino !== old.ino || s.mtimeNs !== old.mtimeNs)) await link(mine, path).catch(() => {});
    await unlink(mine).catch(() => {});
  }

  /** Makes the folder. True if it was not there. */
  async prepare() {
    return !!(await mkdir(this.dir, { recursive: true, mode: 0o700 }));
  }
}
