import { wall } from '../../core/clock.js';
import { hashString, makeRng } from '../../core/random.js';

// Whose night it is. Only the calendar and a few words: no page and no scene, so that it can be tried without either (nights.test.js).
//
// A night begins at noon in Calgary and bears the date of its evening, so nobody is sent home at midnight. Every run of six nights has all six in it, in an
// order of its own, and nobody has two nights running. A few evenings of the year are spoken for.
export const WHO = ['bears', 'hound', 'roper', 'train', 'coyotes', 'balloon'];
const N = WHO.length,
  DAY = 864e5;
const SPOKEN = {
  '12-24': 'train', // it has its lights on for Christmas Eve
  '12-31': 'bears', // the last night of the year belongs to the hosts
  '02-13': 'bears', // the Winter Games of 1988 were opened on that day
  '02-16': 'hound', // and in 1984 a dog came to his first game on that one
};

/** The number of the night an instant belongs to. */
export const nightOf = (ms) => Math.floor((+wall(ms) - DAY / 2) / DAY);
const spoken = (night) => SPOKEN[new Date(night * DAY).toISOString().slice(5, 10)] ?? null;

/** The six nights of a run, in order. */
function run(k) {
  const deck = makeRng(hashString(`rota:${k}`)).shuffle(WHO),
    first = k * N,
    set = deck.map((_, i) => !!spoken(first + i)),
    swap = (i, j) => {
      [deck[i], deck[j]] = [deck[j], deck[i]];
    },
    free = (from) => [from, from + 1, from + 2].find((i) => !set[i]); // two evenings in a run may be spoken for, never three
  for (let i = 0; i < N; i++) if (set[i]) swap(i, deck.indexOf(spoken(first + i)));
  if (!set[N - 1] && deck[N - 1] === spoken(first + N)) swap(N - 1, free(1)); // make room for whoever has the next evening for certain
  return { deck, set, swap, free };
}

/** Who is out on that night. */
export function whose(night) {
  const k = Math.floor(night / N),
    { deck, set, swap, free } = run(k);
  if (!set[0] && deck[0] === run(k - 1).deck[N - 1]) swap(0, free(1));
  return deck[night - k * N];
}

/** A few words about tonight, for the voice at the edge. The note in the corner names them. This does not. */
export const HINTS = {
  bears: [
    ['narrator', 'Two pairs of very large skates are missing from the hut tonight.'],
    ['narrator', 'Somebody has tested the ice on the plaza for weight. It held.'],
  ],
  hound: [
    ['narrator', 'Somebody let the dog out tonight. He knows the way round.'],
    ['magpie', 'There are paw prints all about the Dome tonight, and they are the size of a pancake.'],
  ],
  roper: [
    ['horse', 'Somebody over by the stands is practising with a rope again. I am staying where I am.'],
    ['narrator', 'A rope is going round by the grandstand. It has not caught anything yet. The night is young.'],
  ],
  train: [
    ['conductor', 'We have our lights on tonight. All of them. Mind the gap, and do admire the roof.'],
    ['narrator', 'Somebody spent the afternoon on a ladder beside the train. You will see why.'],
  ],
  coyotes: [
    ['coyote', 'Some cousins of mine are in town. There will be singing. I apologize in advance.'],
    ['coyote', 'Choir practice on the hill tonight. One of us cannot hold a tune. I am not saying who.'],
  ],
  balloon: [
    ['narrator', 'Something large and round is drifting past the Tower tonight. There are two people in it, and they are waving.'],
    ['narrator', 'Somebody up by the Tower has a basket and no wings tonight. It seems to be working.'],
  ],
};
export const hint = (who, night) => {
  const l = HINTS[who]?.[((Math.floor(night / N) % 2) + 2) % 2]; // the other one next time round
  return l ? { who: l[0], text: l[1] } : null;
};
