// npm run seed:demo: fills a folder with made-up people who have voted, and prints the hat checks of eight of them, to open the globe as one of them.
// Run it as often as you like: who is already there stays, with the same hat check. It may run while the globe is open.
// A folder in which somebody real has voted is left alone, for made-up people would be in the draw. And the globe remembers what kind of folder this is.
import { createHmac } from 'node:crypto';
import { crowd } from '../../shared/crowd.js';
import { useById } from '../../shared/uses.js';
import { hatCheck } from '../../shared/words.js';
import { hashHatCheck, newId } from '../secrets.js';
import { openFolder, say, stop } from './keeper.js';

const PEOPLE = [
  { name: 'Riley', use: 'music', why: 'I can still hear the encore.' },
  { name: 'Sam', use: 'own', idea: 'A roller rink with a disco ball', why: 'Because it is round.' },
  { name: 'Noor', use: 'community', why: 'The science fair needs a bigger room.' },
  { name: 'Mei', use: 'studios' },
  { name: 'Kofi', use: 'sports', why: 'Ice time before six in the morning is no fun.' },
  { name: 'Ana', use: 'breakfast', why: 'Pancakes!' },
  { name: 'Dev', use: 'esports' },
  { name: 'Joss', use: 'music', why: 'That roof.' },
];

let at = Date.now();
const { store, settings } = await openFolder('tool', { now: () => at, fresh: true });
if (!store.demo && (await store.run((l) => l.visitors.rows.size + l.ballots.rows.size))) {
  await store.close();
  stop(
    `Real visitors are in ${settings.dataDir}, and made-up ones would be in their draw. Nobody was added.`,
    'Take a folder of its own: DATA_DIR=./data/demo npm run seed:demo',
  );
}
await store.playground();

/** Three words that follow from the salt of this folder: the same on every run, unknown to anybody else. */
function wordsOf(name) {
  const digest = createHmac('sha256', store.salt).update(`demo ${name}`).digest();
  let i = 0;
  return hatCheck((n) => {
    const word = digest.readUInt32BE(i) % n;
    i += 4;
    return word;
  });
}

const closesAt = store.closesAt,
  end = Math.min(Date.now(), closesAt - 36e5);
let fresh = await store.run((l) => {
  if (l.visitors.rows.size) return 0;
  const { visitors, ballots } = crowd({ closesAt, now: end, newId });
  for (const v of visitors) l.visitors.add(v);
  l.load({ ballots });
  l.ballots.stale = true;
  return visitors.length;
});
const people = [];
for (const [i, { name, use, idea, why }] of PEOPLE.entries()) {
  const words = wordsOf(name),
    hash = await hashHatCheck(store.salt, words);
  at = end - (PEOPLE.length - i) * 6e5;
  fresh += await store.run((l) => {
    if (l.byHatCheck(hash)) return 0;
    const v = l.addVisitor({ firstName: name, tz: 'America/Edmonton', hatCheck: hash });
    l.cast(v.id, { use, idea, why });
    return 1;
  });
  people.push([name, words, idea ? `"${idea}"` : useById[use].title]);
}
at = Date.now();
const { voterCount } = await store.run((l) => l.stats());
await store.close();

const wide = (i) => Math.max(...people.map((p) => p[i].length)) + 2;
say(
  ...people.map((p) => p[0].padEnd(wide(0)) + p[1].padEnd(wide(1)) + p[2]),
  '',
  `${fresh ? `${fresh} made-up people are new` : 'Everybody was already there'} in ${settings.dataDir}. ${voterCount} have voted.`,
  'At the gate, choose "I have a hat check" to open the globe as one of these eight.',
  `To see New Year now: DATA_DIR=${settings.dataDir} CHANGEOVER_AT=2026-01-01 npm start`,
);
