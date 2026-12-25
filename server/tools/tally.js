// npm run tally: how the vote went. Until it has closed only how many have voted: whoever keeps the globe is told no more than anybody else.
// The ballots themselves are in ballots.csv, and nobody can keep a keeper from reading them there.
import { USES } from '../../shared/uses.js';
import { openFolder, say, some, when } from './keeper.js';

const { store } = await openFolder('reader');
const { stats, times } = await store.run((l) => ({
  stats: l.stats(),
  times: [...l.ballots.rows.values()].map((b) => Date.parse(b.cast_at)).sort((a, b) => a - b),
}));
const { closed, voterCount, results } = stats,
  out = times.length - voterCount;

say(
  `The vote ${closed ? 'closed' : 'closes'} on ${when(store.closesAt)} in Calgary. ${some(voterCount, 'person has', 'people have')} voted.`,
);
if (out) say(`${some(out, 'more ballot does', 'more ballots do')} not count: void, or for something that is not on the ballot.`);

// Somebody who fills the hat with a machine does it quickly.
let busy = 0,
  from = 0;
for (let i = 0, j = 0; j < times.length; j++) {
  while (times[j] - times[i] > 6e5) i++;
  if (j - i + 1 > busy) [busy, from] = [j - i + 1, times[i]];
}
if (busy > 9) say(`The busiest ten minutes brought ${busy} ballots, from ${when(from)} on.`);

if (closed) {
  const wide = String(Math.max(...results.map((r) => r.votes))).length;
  say(
    '',
    ...results
      .sort((a, b) => b.votes - a.votes)
      .map((r) => `${String(r.votes).padStart(wide + 2)}  ${USES.find((u) => u.id === r.use).title}`),
  );
} else say('What they have voted for is told when the vote has closed.');
await store.close();
