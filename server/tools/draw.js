// npm run draw: for the keeper, to see who was drawn, and to draw another name if the winner does not answer.
// The first draw is none of its business: the globe holds it by itself as soon as the vote has closed.
import { parseArgs } from 'node:util';
import { CLAIM_DAYS } from '../../shared/config.js';
import { openFolder, plain, say, some, stop, when } from './keeper.js';

const HOW = `npm run draw -- --look             who was drawn, and has the winner answered?
npm run draw -- --redraw "why"     the prize goes back into the hat, and another name is drawn. The reason is written into
                                   protocol.csv, so please name nobody in it. With --anyway, too, if the winner has
                                   answered already or still has time to do so.

The first draw needs nobody: the globe holds it by itself when the vote closes.`;

let asked;
try {
  asked = parseArgs({ options: { look: { type: 'boolean' }, redraw: { type: 'string' }, anyway: { type: 'boolean' } } }).values;
} catch {
  stop(HOW);
}
const why = plain(asked.redraw).trim();
if (asked.redraw === undefined ? !asked.look : why.length < 3) stop(HOW);

const { store } = await openFolder(asked.redraw === undefined ? 'reader' : 'tool');
/** What there is to know about the draw that stands. */
const { closed, winner, voters, visitor, claim, passed } = await store.run((l) => ({
  closed: l.closed,
  winner: l.winner && { ...l.winner, number: l.numberOf(l.winner.visitor_id) },
  voters: l.stats().voterCount,
  visitor: l.winner && l.visitors.get(l.winner.visitor_id),
  claim: l.winner && l.claims.get(l.winner.id),
  passed: [...l.draws.rows.values()].filter((d) => d.status === 'passed').length,
}));
const vote = `The vote ${closed ? 'closed' : 'closes'} on ${when(store.closesAt)} in Calgary.`;
if (!closed) stopOrSay(`${vote} ${some(voters, 'ballot is', 'ballots are')} in the hat, and nobody has been drawn.`);
if (!winner)
  stopOrSay(
    `${vote} Nobody has been drawn yet. ${voters ? 'The globe does that by itself as soon as it runs.' : 'There is no ballot in the hat.'}`,
  );

const name = plain(winner.first_name) || 'Somebody',
  number = winner.number ? `number ${winner.number}` : 'a ballot that is no longer there',
  end = Date.parse(winner.drawn_at) + CLAIM_DAYS * 864e5;
if (asked.redraw === undefined) {
  say(`${vote} One of ${some(Number(winner.voters), 'ballot')} was drawn on ${when(winner.drawn_at)}: ${number}, ${name}.`);
  if (winner.status === 'claimed')
    say(
      `${name} has answered${claim ? '. Name, address and wishes are in claims.csv. Delete the row once the prize has gone out.' : ', and the row in claims.csv has been deleted since.'}`,
      `The others ${winner.shown ? 'may' : 'may not'} hear the first name.`,
    );
  else if (!visitor) say('That visitor is no longer in visitors.csv, so nobody can answer. You can draw another name.');
  else
    say(
      `${name} has not answered yet, and ${visitor.letter_at ? `opened the letter on ${when(visitor.letter_at)}, Calgary time` : 'has not opened the letter'}. Until ${when(end)} there is time to do so.`,
    );
  if (passed) say(`Before that the prize was passed on ${passed === 1 ? 'once' : `${passed} times`}. protocol.csv says why.`);
} else {
  if (!asked.anyway && winner.status === 'claimed')
    await leave(`${name} has answered already. Drawing another name deletes what ${name} has sent. If it has to be, add --anyway.`);
  if (!asked.anyway && visitor && Date.now() < end)
    await leave(`${name} has time to answer until ${when(end)}, as the page /draw says. If it has to be sooner, add --anyway.`);
  const drawn = await store.redraw(why);
  if (!drawn) await leave('Nobody else is in the hat, so the draw stays as it is.');
  const { after } = drawn,
    next = await store.run((l) => l.numberOf(after.visitor_id));
  say(
    `The prize has gone back into the hat. One of ${some(Number(after.voters), 'ballot')} was drawn: number ${next}, ${plain(after.first_name)}.`,
    'A letter waits for them in the globe. The reason stands in protocol.csv.',
  );
}
await store.close();

/** Nothing to look at is an answer, but nothing to draw again is a failure. */
function stopOrSay(text) {
  if (asked.redraw !== undefined) stop(text);
  say(text);
  process.exit(0);
}
async function leave(text) {
  await store.close();
  stop(text);
}
