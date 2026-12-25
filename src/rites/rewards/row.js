// Days in a row, and what they bring. Only counting and words: no page, no clock, so that it can be tried without either (row.test.js).
//
// What somebody has been given is theirs for good. Missing a day costs the row and nothing else: the next thing on the list is then as many days away as it
// always was, counted from the new first day.
export const PLACES = 14; // on the card

/** days: how many in a row. what: on the list of things one has. soon: "Tomorrow: ..." said: by the voice, on the day it comes. */
export const GIFTS = [
  {
    id: 'pin',
    days: 2,
    name: 'A pin of the Dome',
    what: 'Enamel on brass, pressed into the leather beside the buckle.',
    soon: 'a pin for the base',
    said: 'Second day in a row. There is a small pin on the base now. It is the Dome.',
  },
  {
    id: 'mitts',
    days: 3,
    name: 'Red mitts',
    what: 'On a string, over the mailbox. Nobody loses those.',
    soon: 'red mitts, on a string',
    said: 'Three days in a row. Somebody has hung red mitts on your mailbox. They are your size.',
  },
  {
    id: 'leather',
    days: 5,
    name: 'A hide of your choice',
    what: 'For the belt round the base. Change it whenever you like.',
    soon: 'four hides for the base to choose from',
    said: 'Five days in a row. You get to choose the leather of the base. It is under More.',
  },
  {
    id: 'stub',
    days: 7,
    name: 'A golden ticket stub',
    what: 'On the desk, beside the globe. It has been somewhere.',
    soon: 'a golden ticket stub on the desk',
    said: 'A whole week in a row. Look at the desk. That ticket stub is made of gold, or very nearly.',
  },
  {
    id: 'buckle',
    days: 10,
    name: 'A trophy buckle',
    what: 'With your initials on it. Riders wait years for one.',
    soon: 'a trophy buckle with your initials',
    said: 'Ten days in a row. That second buckle on the base has your initials on it. Riders wait years for one.',
  },
  {
    id: 'fireworks',
    days: 14,
    name: 'Fireworks',
    what: 'Yours to light, any night you like. It is still best after dark.',
    soon: 'fireworks, whenever you like',
    said: 'Fourteen days in a row. The fireworks are yours now. The matches are under More.',
  },
];
export const giftById = Object.fromEntries(GIFTS.map((g) => [g.id, g]));
export const LEATHERS = [
  ['saddle', 'Saddle'],
  ['black', 'Black'],
  ['oxblood', 'Oxblood'],
  ['turquoise', 'Turquoise'],
];

/** had: ids from earlier days. days: how many in a row today. -> what one has now, what is new, and what comes next in how many days */
export function count({ had = [], days = 0 } = {}) {
  const before = GIFTS.filter((g) => Array.isArray(had) && had.includes(g.id)).map((g) => g.id),
    list = GIFTS.filter((g) => before.includes(g.id) || days >= g.days).map((g) => g.id),
    next = GIFTS.find((g) => !list.includes(g.id)) ?? null;
  return { list, fresh: list.filter((id) => !before.includes(id)), next, left: next ? next.days - Math.max(0, days) : 0 };
}

const NTH = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth'.split(' '),
  NUM = 'no one two three four five six seven eight nine ten eleven twelve thirteen'.split(' ');
/** What the card says about today. visits: { streak, days }, days being all days one has ever been here. best: the longest row so far. */
export function today({ streak = 1, days = 1 } = {}, best = 0) {
  if (streak > PLACES) return `Day ${streak} in a row. The card is full, and you still come. Good.`;
  if (streak === PLACES) return 'Fourteen days in a row. The card is full. Somebody ought to frame it.';
  if (streak > 1) return `Today is your ${NTH[streak - 1]} day in a row.`;
  if (days > 1)
    return best > 1
      ? 'You were away for a bit, so the row begins again. What you were given is yours. It was good to have you, and it is good to have you back.'
      : 'Today is a first day again. Those are good days.';
  return 'Today is a first day. Come by tomorrow, and there are two.';
}
/** And what tomorrow, or the day after it, brings. */
export function ahead({ next, left }) {
  if (!next) return 'That is everything we had. Come anyway.';
  return left <= 1 ? `Tomorrow: ${next.soon}.` : `In ${NUM[left] ?? left} days: ${next.soon}.`;
}
