// Where the guided walk leads. It is one long evening: each length goes on where the shorter one ends, so that whoever wants more sees nothing
// twice. A stop is a secret (src/eggs/catalog.js), and what happens there is that secret's own show. One stop is none: the ballot.
//
//   hour    of the walk's own night, counted on past midnight: 26 is two in the morning
//   home    it begins with the whole globe in view
//   after   seconds to look on once the brand is pressed, where there is more to see
//   least   seconds it lasts at the very least, where that is not the usual
//   say     the words on the strip, where those in the Brand Book would not fit a walk

/** The heart of every walk. The ballot opens by itself, and the walk waits for as long as that takes. Whoever has cast it gets the brand of a secret. */
export const VOTE = {
  id: 'vote',
  brand: 'second-life',
  title: 'Your ballot',
  say: 'Twelve doors, and behind each one something the Dome could be. Open a few and look.',
  waits: 'It keeps, and so does your place in the hat. The red ticket opens it again, any time before New Year.',
  least: 6,
  after: 3,
};
export const LENGTHS = [
  {
    id: 'short',
    name: 'Short',
    minutes: 2,
    stops: [
      { id: 'white-hat', hour: 15.6 },
      { id: 'under-the-roof', hour: 16.1 },
      VOTE,
      { id: 'hidy-and-howdy', hour: 16.6 },
      { id: 'chinook', hour: 17.2, home: true }, // the arch opens over the mountains just before the sun goes down
      { id: 'midway-wheel', hour: 18, after: 8 },
      { id: 'coast-line', hour: 18.3, after: 8 }, // there is still light enough in the sky for the river to hold it
    ],
  },
  {
    id: 'medium',
    name: 'Medium',
    minutes: 5,
    stops: [
      { id: 'elbow-camp', hour: 18.8 },
      { id: 'ride-the-wind', hour: 19.2, after: 8 },
      { id: 'figure-eight', hour: 19.6 },
      { id: 'tower-flame', hour: 20 },
      { id: 'the-hound', hour: 20.4 },
      { id: 'red-light', hour: 20.8 },
      { id: 'c-of-red', hour: 21.2 },
      { id: 'globe-in-globe', hour: 21.8, after: 12 },
      { id: 'four-from-jamaica', hour: 22.4 },
      { id: 'aurora', hour: 23, home: true, after: 8 },
    ],
  },
  {
    id: 'full',
    name: 'Full',
    minutes: 10,
    stops: [
      { id: 'spring-of-89', hour: 23.4 },
      { id: 'high-water', hour: 23.8 },
      { id: 'moustache', hour: 24.4, home: true },
      {
        id: 'bull-on-the-buckle',
        hour: 25,
        say: 'Shake the globe a hundred times and he has had enough of you. He snorts, and then he goes back to being brass.',
      },
      { id: 'night-herd', hour: 26, after: 8 }, // that is when they ride
      { id: 'makers-mark', hour: 27 },
      {
        id: 'breath',
        hour: 28.5,
        home: true,
        say: 'Press and hold the glass to fog it, then draw in it with a finger. It fades, as it should.',
      },
      { id: 'windshield', hour: 30, home: true },
      { id: 'snow-with-ears', hour: 33 },
      { id: 'three-sisters', hour: 33.8 }, // the sun comes up, and they see it first
      { id: 'pancakes', hour: 34.4 },
      { id: 'your-brick', hour: 35 },
      { id: 'magpie', hour: 35.8 },
      { id: 'the-eagle', hour: 36.6, after: 8 },
      { id: 'bow-trout', hour: 37.4 },
      { id: 'half-mile', hour: 38, after: 8 },
      { id: 'eight-seconds', hour: 38.8, after: 8 },
      { id: 'fancy-roper', hour: 39.6, home: true },
      { id: 'glass-floor', hour: 40.6 },
      { id: 'sun-in-the-saddle', hour: 41.4 },
      { id: 'one-line', hour: 41.8, home: true },
      {
        id: 'say-the-word',
        hour: 42.2,
        home: true,
        say: 'Yahoo! Five letters, both arms in the air. Type it yourself some time. A few other words work too.',
      },
    ],
  },
];
/** What belongs to the turn of the year, and can be seen only once it has turned. */
export const NEW_YEAR = {
  id: 'new-year',
  name: 'New Year',
  minutes: 3,
  stops: [
    { id: 'eighty-eight', after: 8 },
    { id: 'names-in-the-hat', least: 5, after: 4 }, // the clock of the walk stands still while midnight plays
    { id: 'first-sunrise', after: 12 }, // the sun is not quite up when it is found
  ],
};

/** Once the hat has gone round there is no ballot any more. The secret behind it can still be seen. */
const AFTERWARDS = { id: VOTE.brand, hour: 16.3 };

const all = () => true;
/** The secret whose brand a stop brings. */
export const brandOf = (stop) => stop.brand ?? stop.id;
/** 1, 2, 3, or 4 for the brands of the New Year alone. */
export const levelOf = (id) => (id === NEW_YEAR.id ? 4 : LENGTHS.findIndex((l) => l.id === id) + 1);
const parts = (level, turned) => (level === 4 ? [NEW_YEAR] : [...LENGTHS.slice(0, level), ...(turned && level === 3 ? [NEW_YEAR] : [])]);
const inPart = (part, turned) => (turned ? part.stops.map((s) => (s === VOTE ? AFTERWARDS : s)) : part.stops);

// can(id): whether that stop can be shown at all. A secret nobody has built yet is passed over, and so is the ballot of somebody who has voted.
export const stopsOf = (level, turned = false, can = all) =>
  parts(level, turned)
    .flatMap((l) => inPart(l, turned))
    .filter((s) => can(s.id));
/** What is left of it; `found` has(id). */
export const leftOf = (level, found, turned = false, can = all) => stopsOf(level, turned, can).filter((s) => !found.has(brandOf(s)));
/** Minutes for what is left: 2, 5 and 10 for somebody who begins, 3 more after the short one. The ballot is not counted: it takes what it takes. */
export function minutesOf(level, found, turned = false, can = all) {
  let sum = 0,
    before = 0;
  for (const l of parts(level, turned)) {
    const own = l === NEW_YEAR ? l.minutes : l.minutes - before,
      secrets = inPart(l, turned).filter((s) => s !== VOTE);
    if (l !== NEW_YEAR) before = l.minutes;
    sum += (own * secrets.filter((s) => can(s.id) && !found.has(s.id)).length) / secrets.length;
  }
  return sum && Math.max(1, Math.round(sum));
}
/** The next longer one that still has something to show, or 0. */
export function longerOf(level, found, turned = false, can = all) {
  for (let l = level + 1; l <= LENGTHS.length; l++) if (leftOf(l, found, turned, can).some((s) => s !== VOTE)) return l;
  return 0;
}
/** Brands that have to wait for the New Year. */
export const laterOf = (found) => NEW_YEAR.stops.filter((s) => !found.has(s.id)).length;

/** Seconds a stop lasts: until everything has been read, and a little longer than its show. `pressed`: when its brand was pressed, or null. */
export function lasts({ id, after, least }, words, pressed) {
  const full = LENGTHS[2].stops.some((s) => s.id === id),
    read = 2.2 + words * 0.31;
  return Math.max(least ?? (full ? 11.5 : 17), read, pressed == null ? Infinity : pressed + (after ?? (full ? 3.6 : 5)));
}
/** That hour of day, counted on or back by whole days, which lies nearest to `from`. */
export const nearest = (hour, from) => hour + 24 * Math.round((from - hour) / 24);
