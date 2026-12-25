import { makeRng } from '../../core/random.js';
import { ADVICE, NUMBERS, RANKS, RIDES } from './cards.js';

// One card for one visitor on one day. Pure: the same two words in, the same card out, on any machine.
// The rides lie in a deck that is shuffled anew every forty days and dealt one a day, so nothing comes twice before the deck is through, and after a bad day
// there is always a better one.
const DAY = 864e5;
/** Days since 1 January 1970 for a key like 2027-01-01. */
export const dayNumber = (key) => {
  const [y, m, d] = String(key).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY) || 0;
};
const shuffled = (name, n) => {
  const order = [...Array(n).keys()],
    r = makeRng(name);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
};
/** The card of this day from a deck of n that belongs to `name`. */
const deal = (name, n, day) => shuffled(`${name}:${Math.floor(day / n)}`, n)[day % n];

const poor = (i) => !!RANKS[RIDES[i].rank].kick;
/** Forty days in their order. The first one and the last are never poor, and no two poor ones stand side by side. */
export function deck(who, round) {
  const order = shuffled(`rides:${who}:${round}`, RIDES.length),
    good = order.filter((i) => !poor(i)),
    bad = order.filter(poor),
    gaps = shuffled(`gaps:${who}:${round}`, good.length - 1).slice(0, bad.length); // between two good ones there is room for one
  return good.flatMap((i, at) => {
    const n = gaps.indexOf(at);
    return n < 0 ? [i] : [i, bad[n]];
  });
}

export function cast(who, key) {
  const day = dayNumber(key),
    n = RIDES.length,
    { rank, verse } = RIDES[deck(who, Math.floor(day / n))[day % n]],
    { tone } = RANKS[rank],
    three = shuffled(`heads:${who}:${key}`, ADVICE.length)
      .slice(0, 3)
      .sort((a, b) => a - b),
    [number, note] = NUMBERS[deal(`number:${who}`, NUMBERS.length, day)];
  return {
    day: key,
    rank,
    verse,
    number,
    note,
    advice: three.map((i) => {
      const a = ADVICE[i];
      return { id: a.id, name: a.name, line: a[tone][deal(`${a.id}:${tone}:${who}`, a[tone].length, day)] };
    }),
  };
}
export { RANKS };
