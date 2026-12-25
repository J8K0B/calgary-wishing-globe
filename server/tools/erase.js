// npm run erase: for the keeper, when somebody has lost the hat check and asks to be forgotten. It deletes what the button in the globe's settings deletes:
// the visitor in every file, and in everything that was put aside.
import { parseArgs } from 'node:util';
import { openFolder, plain, say, stop, when } from './keeper.js';

const HOW = `npm run erase -- 57          whose ballot has the number 57? (A visitor's id, v_..., will do as well.)
npm run erase -- 57 --yes    deletes this visitor everywhere, for good`;

let asked;
try {
  asked = parseArgs({ options: { yes: { type: 'boolean' } }, allowPositionals: true });
} catch {
  stop(HOW);
}
const [who, more] = asked.positionals;
if (!/^(?:\d+|v_\w+)$/.test(who ?? '') || more) stop(HOW);

const { store } = await openFolder(asked.values.yes ? 'tool' : 'reader');
const found = await store.run((l) => {
  const id = who.startsWith('v_') ? who : l.ballots.get(String(Number(who)))?.visitor_id,
    v = l.visitors.get(id);
  if (!v) return null;
  const about = { name: plain(v.first_name), since: v.created_at, number: l.numberOf(id), won: l.winner?.visitor_id === id };
  if (asked.values.yes) l.erase(id);
  return about;
});
await store.close();
if (!found) stop(`No visitor belongs to ${who}.`);

const { name, since, number, won } = found;
if (asked.values.yes)
  say(`${name} is gone from every file.${won ? ' The prize is back in the hat, and the globe draws another name.' : ''}`);
else
  say(
    `${name} first came on ${when(since)}, and ${number ? `has ballot number ${number}` : 'has not voted'}.${won ? ` ${name} is the one who was drawn. The prize would go back into the hat.` : ''}`,
    `To delete everything about ${name}, for good: npm run erase -- ${who} --yes`,
  );
