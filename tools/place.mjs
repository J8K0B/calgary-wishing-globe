// Software-rendered browsers are heavy, so tools that run side by side share a few places (SHOT_SLOTS, default 3):
// first come, first served. const free = await place(); ... free();
import {
  closeSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';

const SLOTS = Number(process.env.SHOT_SLOTS || 3),
  QUEUE = `${tmpdir()}/calgary-queue`,
  held = new Set();
let count = 0;
const drop = (f) => {
  held.delete(f);
  try {
    unlinkSync(f);
  } catch {
    /* gone */
  }
};
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
const owner = (f) => {
  try {
    return Number(readFileSync(f, 'utf8'));
  } catch {
    return 0;
  }
};
const leave = () => {
  for (const f of [...held]) if (!f.endsWith('.lock') || owner(f) === process.pid) drop(f);
};
process.on('exit', leave);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(s, () => {
    leave();
    process.exit(1);
  });

export async function place() {
  if (process.env.SHOT_NOW) return () => {}; // SHOT_NOW=1: a short look need not queue
  mkdirSync(QUEUE, { recursive: true });
  const ticket = `${String(Date.now()).padStart(15, '0')}-${process.pid}-${count++}`,
    mine = `${QUEUE}/${ticket}`;
  writeFileSync(mine, '');
  held.add(mine);
  for (let told = false; ;) {
    const line = readdirSync(QUEUE)
        .filter((t) => alive(Number(t.split('-')[1])) || drop(`${QUEUE}/${t}`))
        .sort(),
      before = line.indexOf(ticket);
    for (let i = 0; i < SLOTS && before < SLOTS; i++) {
      const f = `${tmpdir()}/calgary-shot-${i}.lock`;
      // Only the first in line clears away what a killed job has left, or two of them would clear and take the same place.
      if (before === 0)
        try {
          const pid = Number(readFileSync(f, 'utf8'));
          if (pid ? !alive(pid) : Date.now() - statSync(f).mtimeMs > 240000) unlinkSync(f);
        } catch {
          /* free */
        }
      // taken
      try {
        const d = openSync(f, 'wx');
        writeSync(d, String(process.pid));
        closeSync(d);
      } catch {
        continue;
      }
      drop(mine);
      held.add(f);
      const beat = setInterval(() => {
        try {
          const t = new Date();
          utimesSync(f, t, t);
        } catch {
          /* gone */
        }
      }, 30000);
      beat.unref();
      return () => {
        clearInterval(beat);
        if (owner(f) === process.pid) drop(f);
        else held.delete(f);
      };
    }
    if (!told) {
      told = true;
      if (before >= 0)
        console.error(
          `waiting for a browser place: ${before} before this one. When only behaviour matters, tools/app.mjs --dpr 0.4 --quality low draws six times fewer pixels and ends much sooner; pictures come sooner with fewer and smaller cells`,
        );
    }
    await new Promise((r) => setTimeout(r, 250 + Math.random() * 250));
  }
}
