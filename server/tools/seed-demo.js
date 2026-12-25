// npm run seed:demo: puts the visitors of the matching fixture into DATA_DIR, beside whatever is there, and prints their
// charm codes. Run it as often as you like: visitors that are already there stay as they are, with the same codes.
// It may run while the globe is open.
import { createHmac } from 'node:crypto';
import { FIXTURE } from '../../shared/fixture.js';
import { Problem } from '../../shared/ledger.js';
import { charmCode } from '../../shared/words.js';
import { hashCharm } from '../secrets.js';
import { readSettings } from '../settings.js';
import { Store } from '../store.js';

const DAY = 864e5,
  settings = readSettings();
let shift = 0; // Ivan made his first wish yesterday
const store = new Store({
  dataDir: settings.dataDir,
  now: () => Date.now() - shift,
  changeover: () => settings.changeover,
  warn: (text) => console.warn(`! ${text}`),
});
await store.open().catch((e) => {
  console.error(`! Nobody was added${e instanceof Problem ? '. Mend the file first' : `: ${e.message}`}.`);
  process.exit(1);
});

/** The code of a demo visitor follows from the salt of this globe: the same on every run, unknown to anyone else. */
function codeOf(name) {
  const digest = createHmac('sha256', store.salt).update(`demo ${name}`).digest();
  let at = 0;
  return charmCode((n) => {
    const word = digest.readUInt32BE(at) % n;
    at += 4;
    return word;
  });
}

const names = [...new Set(FIXTURE.map((f) => f.firstName))],
  lines = [];
let fresh = 0;
for (const name of names) {
  const code = codeOf(name),
    charmHash = await hashCharm(store.salt, code),
    mine = FIXTURE.filter((f) => f.firstName === name);
  fresh += await store.run((l) => {
    if (l.byCharm(charmHash)) return 0;
    shift = Math.max(...mine.map((f) => f.daysAgo ?? 0)) * DAY; // the first visit was no later than the first wish
    const v = l.addVisitor({ firstName: name, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, charmHash });
    for (const f of mine) {
      shift = (f.daysAgo ?? 0) * DAY;
      l.addWish(v.id, f);
    }
    shift = 0;
    return 1;
  });
  lines.push([name, code, mine.map((f) => `"${f.text}"${f.aboutName ? ` (about ${f.aboutName})` : ''}`).join(' and ')]);
}
const { matches } = await store.run((l) => ({ matches: l.matches.rows.size }));
await store.close();

const wide = (i) => Math.max(...lines.map((l) => l[i].length)) + 2;
for (const l of lines) console.log(l[0].padEnd(wide(0)) + l[1].padEnd(wide(1)) + l[2]);
console.log(
  `\n${fresh ? `${fresh} demo visitors are new` : 'All demo visitors were already there'} in ${settings.dataDir}; matches.csv holds ${matches} matches.`,
);
console.log('At the gate, choose "I have a charm code" to open the globe as one of them.');
if (settings.changeover > Date.now())
  console.log(
    `Notices wait for the changeover (${new Date(settings.changeover).toISOString()}). To see them now: CHANGEOVER_AT=2026-01-01T00:00:00Z npm start`,
  );
