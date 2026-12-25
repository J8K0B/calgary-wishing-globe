// What the globe says of its own accord. voices.system.js decides which of it, and when.
// {n} is the first name of whoever is looking. Somebody who looks into a friend's globe before having one of their own has none: then a line with {n} in it is
// left out, so every group has some without. {o}: the owner of a friend's globe. {k}: a number in words, {K} the same at the beginning of a sentence.
//
//   [id, who, text, when(c), rank, k(c)]     c: see `moment` in voices.system.js. rank: what matters most today comes first. Both of the last may be left out
// Whoever adds one: something true or something friendly, in one breath. The Dome is standing and loved, and nobody here worries about it.

const ONES =
    'no one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
      ' ',
    ),
  TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
/** Numbers are spoken here, not printed. */
export const inWords = (n) =>
  n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10) - 2] + (n % 10 ? `-${ONES[n % 10]}` : '') : n.toLocaleString('en-CA');

const on = (month, day) => (c) => c.month === month && c.day === day;
const row = (k) => (c) => c.mine && c.firstToday && c.streak === k;
const winter = (c) => c.month === 12 || c.month < 3;
/** So many full days are left to put a ballot into the hat, and this one has not. */
const left = (from, to) => (c) => c.mine && !c.voted && c.days >= from && c.days < to;

/** On entering, one of these: the first group that has something to say, and in it a line not heard this week. The first five groups are about the day
 *  itself: if a second one of them has something to say, it does so a little later. */
export const TODAY = 5;
export const GREETINGS = [
  [
    // somebody else's globe
    ['guest-1', 'narrator', 'This is {o}’s globe, {n}. You may shake it. Everybody does.', (c) => !c.mine && c.n],
    ['guest-2', 'narrator', 'This is {o}’s globe. You may shake it. Everybody does.', (c) => !c.mine && !c.n],
  ],
  [
    ['first-1', 'narrator', 'Welcome to Calgary, {n}. You can keep your boots on.', (c) => c.first],
    ['friend-1', 'narrator', 'One more friend of yours has a globe now, {n}. Go and shake it.', (c) => c.friends === 1],
    [
      'friend-n',
      'narrator',
      '{K} more of your friends have a globe now, {n}. This is how rumours start.',
      (c) => c.friends > 1,
      (c) => c.friends,
    ],
  ],
  [
    // days that have a custom of their own
    ['d-1221', 'narrator', 'The shortest day of the year, {n}. From tomorrow on it can only get better.', on(12, 21)],
    ['d-1224', 'narrator', 'Christmas Eve, {n}. The roads are empty and every kitchen in town is full.', on(12, 24)],
    ['d-1225', 'narrator', 'Merry Christmas, {n}, if you keep it. The cook has made too many pancakes either way.', on(12, 25)],
    ['d-1226', 'narrator', 'Boxing Day, {n}. Half the city is out shopping. The other half is on skates.', on(12, 26)],
    ['d-1230', 'narrator', 'Nearly there, {n}. The year has one good day left in it.', on(12, 30)],
    ['d-1231', 'narrator', 'The last day of the year, {n}. At midnight everybody looks up. Bring mitts.', on(12, 31)],
    ['d-0101', 'narrator', 'Happy New Year, {n}. This one still has the wrapping on.', (c) => c.turned && on(1, 1)(c)],
    ['d-0102', 'narrator', 'The second of January, {n}. Everybody is still writing the wrong year.', on(1, 2)],
    [
      'd-work',
      'horse',
      'Back to work, {n}? I asked for one more week. They said I do not have a job.',
      (c) => c.month === 1 && c.weekday === 1 && c.day < 9 && c.day > 2,
    ],
    ['d-0213', 'narrator', 'On this day in 1988 the Winter Games opened here, {n}. Some of us still have the jacket.', on(2, 13)],
    [
      'd-family',
      'narrator',
      'It is Family Day, {n}. Bring everybody. The griddle is long enough.',
      (c) => c.month === 2 && c.weekday === 1 && c.day > 14 && c.day < 22,
    ],
    ['d-0701', 'narrator', 'Happy Canada Day, {n}. In here it is still snowing, which seems about right.', on(7, 1)],
    [
      'd-july',
      'narrator',
      'July, {n}. Half the city is wearing a hat, and most of the hats are new.',
      (c) => c.month === 7 && c.day > 2 && c.day < 20,
    ],
    ['d-dec', 'narrator', 'December again, {n}. We have been ready since the last one.', (c) => c.month === 12 && c.day < 15 && c.turned],
  ],
  [
    // days in a row that bring nothing but a word. The others are spoken for (rewards.system.js)
    ['row-2', 'narrator', 'Two days in a row, {n}. That is how it starts.', row(2)],
    ['row-3', 'narrator', 'Third day in a row, {n}. One could set a clock by you.', row(3)],
    ['row-4', 'narrator', 'Fourth day in a row, {n}. We have started to keep a stool for you.', row(4)],
    ['row-5', 'cook', 'Five days in a row, {n}. I know how you like them by now.', row(5)],
    ['row-6', 'coyote', 'Six days in a row, {n}. I have stopped sniffing your boots. You are family.', row(6)],
    ['row-7', 'narrator', 'A whole week, {n}. Again. We noticed the first time, too.', row(7)],
    [
      'row-n',
      'narrator',
      'Day {k} in a row, {n}. Nobody here is counting. The bull is.',
      (c) => c.mine && c.firstToday && c.streak > 7,
      (c) => c.streak,
    ],
  ],
  [
    // after a while away
    ['away-long', 'narrator', 'It has been {k} days, {n}. Nobody has taken your chair.', (c) => c.away >= 21, (c) => c.away],
    ['away-week', 'narrator', '{K} days, {n}. We left the light on.', (c) => c.away >= 7 && c.away < 21, (c) => c.away],
    [
      'away-few',
      'narrator',
      'You have missed {k} days of weather, {n}. We kept some for you.',
      (c) => c.away >= 3 && c.away < 7,
      (c) => c.away - 1,
    ],
    ['away-one', 'horse', 'You were not here yesterday, {n}. I told them you were busy. You owe me a carrot.', (c) => c.away === 2],
  ],
  [
    // the second time in one day
    ['again-1', 'narrator', 'Back already, {n}. The coffee is still warm.', (c) => c.again],
    ['again-2', 'horse', 'You again, {n}. Good. I had a thought and nobody to tell.', (c) => c.again],
    ['again-3', 'narrator', 'Did you leave your mitts here, {n}? Try the other pocket first.', (c) => c.again],
    ['again-4', 'cook', 'Seconds, {n}? That is what I like to see.', (c) => c.again],
  ],
  [
    // the sky just now
    [
      'moon',
      'narrator',
      'A full moon tonight, {n}. It fits into the saddle if you turn the globe a little.',
      (c) => c.night && c.fullMoon && c.weather !== 'flurry',
    ],
    [
      'warm',
      'narrator',
      'There is a chinook today, {n}. Leave your coat open now and look for it tomorrow.',
      (c) => c.weather === 'chinook',
    ],
    ['flurry', 'narrator', 'It is snowing hard today, {n}. Nobody has mentioned it.', (c) => c.weather === 'flurry'],
    ['stars', 'narrator', 'A clear night, {n}. Every star has turned up.', (c) => c.night && c.weather === 'clear'],
    [
      'mist',
      'narrator',
      'Fog on the river today, {n}. The bridge leads somewhere. We are fairly sure.',
      (c) => c.weather === 'mist' && !c.night,
    ],
  ],
  [
    // the hour
    ['h-small-1', 'narrator', 'It is late, {n}. Or early. The Tower does not mind.', (c) => c.hour < 4.5],
    ['h-small-2', 'narrator', 'Nobody else is up, {n}, except the magpie, and the magpie is up to something.', (c) => c.hour < 4.5],
    ['h-dawn', 'narrator', 'You are up before the griddle, {n}. That takes some doing.', (c) => c.hour >= 4.5 && c.hour < 7],
    ['h-morning-1', 'narrator', 'Morning, {n}. The bridge is already busy.', (c) => c.hour >= 7 && c.hour < 11],
    [
      'h-morning-2',
      'cook',
      'Good morning, {n}. The first ones always stick. You are just in time for the second ones.',
      (c) => c.hour >= 7 && c.hour < 10.5,
    ],
    [
      'h-morning-3',
      'narrator',
      'Good morning, {n}. Your name is still fresh in the snow.',
      (c) => c.mine && c.name > 0.6 && c.hour >= 7.5 && c.hour < 11,
    ],
    ['h-noon', 'narrator', 'Noon, {n}. Downtown is out looking for its lunch.', (c) => c.hour >= 11 && c.hour < 13],
    [
      'h-after-1',
      'narrator',
      'Good afternoon, {n}. The sun is going down already. It is on winter hours.',
      (c) => winter(c) && c.hour >= 14.5 && c.hour < 16.5,
    ],
    [
      'h-after-2',
      'narrator',
      'Good afternoon, {n}. There is a line at the mini donuts, and it is worth it.',
      (c) => c.hour >= 13 && c.hour < 16.5,
    ],
    ['h-dusk', 'narrator', 'Good evening, {n}. You are in time for the lights.', (c) => c.hour >= 16 && c.hour < 18.5],
    [
      'h-evening-1',
      'narrator',
      'Good evening, {n}. It is two all in the third, if anybody asks.',
      (c) => c.hockey && c.hour >= 18 && c.hour < 23,
    ],
    ['h-evening-2', 'narrator', 'Good evening, {n}. The river has the night shift.', (c) => c.hour >= 18 && c.hour < 23],
    ['h-late', 'narrator', 'It is getting late, {n}. We will leave the Tower on for you.', (c) => c.hour >= 22],
  ],
];

/** Later, when nothing else is going on. */
export const IDLE = [
  // the ballots
  ['left-9', 'narrator', '{K} days left to vote, {n}. The hat is patient. It is a hat.', left(7, 30), 2, (c) => c.days],
  ['left-6', 'hat', 'There is still room in here for your ballot, {n}. {K} days. I am not going anywhere.', left(4, 7), 2, (c) => c.days],
  ['left-3', 'narrator', '{K} more days for the ballots, {n}. What would you put in the Dome?', left(2, 4), 2, (c) => c.days],
  ['left-1', 'narrator', 'Tomorrow at midnight the hat goes round, {n}. Yours would fit in easily.', left(1, 2), 2],
  ['left-0', 'narrator', 'Today is the last day for the ballots, {n}. Until midnight, Calgary time.', left(0, 1), 2],
  [
    'lamp-1',
    'narrator',
    'Lamp {k} is still on, {n}. We check it every evening.',
    (c) => c.mine && c.voted && c.night,
    0,
    (c) => String(c.lamp),
  ],
  ['lamp-2', 'narrator', 'Every lamp on the rim is an idea somebody had for the Dome.', (c) => c.night && c.lamps > 2],
  ['doors', 'narrator', 'At midnight everybody meets at the doors, {n}. See you there.', (c) => c.days === 0, 1],
  [
    'done',
    'hat',
    'I have been round, {n}. They all wanted something good for the Dome. It was a nice evening.',
    (c) => c.turned && c.since < 6,
    1,
  ],

  // something to come back for
  ['soon-pin', 'narrator', 'Look in again tomorrow, {n}. Something small and shiny is on its way here.', (c) => c.tomorrow === 'pin', 1],
  ['soon-mitts', 'narrator', 'Somebody is knitting, {n}. It should be done by tomorrow.', (c) => c.tomorrow === 'mitts', 1],
  [
    'soon-leather',
    'narrator',
    'The saddler was here and measured the base, {n}. Something about tomorrow.',
    (c) => c.tomorrow === 'leather',
    1,
  ],
  [
    'soon-stub',
    'coyote',
    'Tomorrow makes a week, {n}. I would keep an eye on the desk. You did not hear it from me.',
    (c) => c.tomorrow === 'stub',
    1,
  ],
  [
    'soon-buckle',
    'narrator',
    'Somebody asked for your initials, {n}. They want to come back tomorrow with a hammer.',
    (c) => c.tomorrow === 'buckle',
    1,
  ],
  [
    'soon-fireworks',
    'coyote',
    'A box came for you, {n}. It says to keep it away from coyotes. It is to be opened tomorrow.',
    (c) => c.tomorrow === 'fireworks',
    1,
  ],
  ['card', 'announcer', 'I have a new card for you, {n}. One a day. No, I will not say what is on it.', (c) => c.card, 1],

  // the place
  ['pillar', 'narrator', 'There is not one pillar inside the Dome, {n}. The roof hangs from cables, like a hammock.', () => true],
  ['hats', 'narrator', 'Two of the towers downtown are wearing cowboy hats, {n}. That is not a figure of speech.', () => true],
  ['river', 'narrator', 'The river runs under the ice all winter, {n}. It has somewhere to be.', winter],
  ['weather', 'narrator', 'If you do not like the weather, {n}, wait ten minutes. That is the whole forecast.', () => true],
  [
    'warmer',
    'narrator',
    'On a January day in 1983 it warmed up by thirty degrees here in four hours. People still talk about what they were wearing.',
    () => true,
  ],
  ['plugs', 'narrator', 'The parking lots here have sockets for cars, {n}. Visitors think they are all electric.', winter],
  [
    'peaks',
    'narrator',
    'The mountains are an hour away, {n}. On a day like this they come to the window.',
    (c) => !c.night && c.weather !== 'flurry' && c.weather !== 'mist',
  ],
  ['mitt', 'narrator', 'There is one mitt on the post by the bench, {n}. Somebody always comes back for it.', () => true],
  ['skater', 'narrator', 'The skater on the plaza fell four hundred times to learn this, {n}. The ice remembers every one.', () => true],
  ['game', 'narrator', 'Ask anybody here about the spring of 2004, {n}. Sit down first.', () => true],
  ['bell', 'narrator', 'If a bell rings on the Peace Bridge, {n}, it is a bicycle. Keep to the right and wave.', () => true],
  [
    'name',
    'narrator',
    'Your name is on the roof again, {n}, in fresh snow. Nobody will say who. One of them has wet boots.',
    (c) => c.mine && c.name > 0.3,
  ],
  [
    'book',
    'narrator',
    'There are {k} brands in your book now, {n}. The iron is still warm.',
    (c) => c.mine && c.found > 1,
    0,
    (c) => c.found,
  ],
  ['stay', 'narrator', 'You have been here for half an hour, {n}. Nobody is complaining.', (c) => c.minutes > 29 && c.minutes < 45, 1],
  [
    'nights',
    'narrator',
    'If you are on nights, {n}, so are the river and the plows. You are in good company.',
    (c) => c.hour < 5.5 || c.hour > 23,
  ],

  // and those who live in it
  ['horse-1', 'horse', 'They named me after a two-dollar coin, {n}. I try not to think about it.', () => true],
  ['horse-2', 'horse', 'I stand next to free pancakes all day, {n}. Nobody has thought that through.', () => true],
  ['horse-3', 'horse', 'The one on the buckle gets eight seconds of fame, {n}. I get carrots. I know what I prefer.', () => true],
  ['magpie-1', 'magpie', 'I came second, {n}. I would like to see those ballots.', () => true],
  ['magpie-2', 'magpie', 'Something shiny fell off the base, {n}. No, it did not. Look over there.', (c) => !c.night],
  ['cook', 'cook', 'The first one always sticks, {n}. After that it is art.', (c) => c.hour > 5 && c.hour < 13],
  ['hat', 'hat', 'I take a size two hundred, {n}. People keep asking.', () => true],
  ['hidy', 'hidy', 'My brother says hello, {n}. He is busy holding on to his hat.', () => true],
  ['howdy', 'howdy', 'My sister told you I was busy, {n}. I am never busy. Hello.', () => true],
  ['conductor', 'conductor', 'Next stop, the Dome. After that, the Dome again. It is a small globe.', () => true],
  ['announcer', 'announcer', 'Step right up, {n}. No? Later, then. I am here all year.', () => true],
  [
    'coyote',
    'coyote',
    'I am not a dog, {n}. I only look like one when I bring the mail. And when I sleep. And when there is bacon.',
    () => true,
  ],
];

/** After something has happened. */
export const REPLIES = {
  shake: [
    ['shake-1', 'horse', 'I was standing perfectly well, {n}.'],
    ['shake-2', 'cook', 'That was somebody’s breakfast, {n}.'],
    ['shake-3', 'narrator', 'That will take a minute to come down, {n}. It usually has a good time.'],
    ['shake-4', 'narrator', 'Everybody all right? Everybody is all right.'],
    ['shake-5', 'magpie', 'Do that again. I had just picked my spot.'],
  ],
  many: [['shakes-50', 'narrator', 'That was the fiftieth time, {n}. The bull on the buckle is counting too, and he is a light sleeper.']],
  dawn: [
    ['dawn-1', 'narrator', 'It is getting light, {n}. Look at the roof. Somebody is up there again.', (c) => c.mine && !on(1, 1)(c)], // the first sunrise of the year has words of its own
    ['dawn-2', 'narrator', 'First light. The mountains get it before anybody else does.', (c) => !on(1, 1)(c)],
  ],
  roof: [
    ['roof-1', 'narrator', 'Look at the roof, {n}. Somebody is up there, and they are writing something.'],
    ['roof-2', 'narrator', 'Somebody is up on the roof. They are writing something.'],
  ],
  dusk: [
    ['dusk-1', 'narrator', 'There go the lights, {n}.'],
    ['dusk-2', 'narrator', 'The sun has gone behind the mountains, as agreed.'],
  ],
};

/** How a riddle is passed on, one a visit. {r} is the riddle, as it stands in the Brand Book. */
export const LETTERS = [
  ['pass-1', 'magpie', '“{r}” You did not hear it from me, {n}.'],
  ['pass-2', 'horse', 'Heard over the fence: “{r}”'],
  ['pass-3', 'coyote', 'Somebody asked me to pass this on, {n}: “{r}”'],
  ['pass-4', 'conductor', 'Left on a seat in the second car: “{r}”'],
  ['pass-5', 'cook', 'This was on a napkin, {n}: “{r}”'],
];
