import { atText } from '../../ui/when.js';

// What is said at midnight. Little, because there is a lot to look at.
const to = (name) => (name ? `, ${name}` : '');
export const WORDS = {
  hour: 'The last hour of the year. The lamps on the rim turn to gold now, one by one. When the ring is full, it is midnight.',
  five: 'Five more minutes. Stay close to the glass.',
  gather: 'Under a minute. The whole city is looking up.',
  hat: 'The hat goes round. Every ballot is in there.',
  count: ['Ten! Nine! Eight!', 'Seven! Six! Five!', 'Four! Three! Two! One!'],
  aloud: 'Midnight in Calgary. Fireworks go up over the Dome, and the ring of lamps is all gold.',
  greet: (name) => `Happy New Year${to(name)}.`,
  belated: (name) => `A little late, but it is meant: happy New Year${to(name)}.`,
  chance: 'And now the hat. Every ballot in it has the same chance.',
  toss: 'Up they go.',
  gold: 'One of them turns to gold. Nobody knows yet whose it is.',
  howl: 'The coyote has it, and knows the way.',
  post: 'Stay a moment. There is post for everybody.',

  // for those who were not there
  late: 'Midnight came while you were out. So here it is again, just for you.',
  newcomer: 'This is how the year began here.',
  will: 'A rehearsal, just for you.',
  did: 'Once more, then.',
  back: (clock) => `That was the rehearsal. The real one is on New Year’s Eve, ${atText(clock)}.`,
};
