// Where the guided walk leads. It is one long evening: each length goes on where the shorter one ends, so that whoever wants more sees nothing
// twice. A stop is a secret (src/eggs/catalog.js), and what happens there is that secret's own show.
//
//   hour    of the walk's own night, counted on past midnight: 26.5 is half past two in the morning
//   home    it begins with the whole globe in view
//   after   seconds to look on once the stamp is pressed, where there is more to see
//   say     the words on the strip, where those in the stamp book would not fit a walk
export const LENGTHS = [
  {
    id: 'short',
    name: 'Short',
    minutes: 2,
    stops: [
      { id: 'diamond-fuji', hour: 15.9 },
      { id: 'bleating-snow', hour: 16.8 },
      { id: 'ring-bell', hour: 17.6 },
      { id: 'tanuki', hour: 18.6, after: 8 },
      { id: 'globe-in-globe', hour: 19.6, after: 13 },
    ],
  },
  {
    id: 'medium',
    name: 'Medium',
    minutes: 5,
    stops: [
      { id: 'kitsune', hour: 20.2 },
      { id: 'paper-lightning', hour: 20.6 },
      {
        id: 'lantern-ghost',
        hour: 21,
        say: 'Do not look straight at it. An old paper lantern may split along a rib and stick out its tongue, but it is shy about it.',
      },
      { id: 'kappa', hour: 21.4 },
      { id: 'mirror-dragon', hour: 21.8 },
      { id: 'omikuji', hour: 22.2, after: 9 },
      { id: 'bamboo-cutter', hour: 22.6 },
      { id: 'yuki-onna', hour: 23, home: true },
      { id: 'moon-rabbit', hour: 23.5 },
      { id: 'summit-shrine', hour: 24 },
    ],
  },
  {
    id: 'full',
    name: 'Full',
    minutes: 10,
    stops: [
      { id: 'subaru', hour: 24.2 }, // they set before dawn
      { id: 'kasa-obake', hour: 24.6 },
      { id: 'tengu', hour: 25 },
      { id: 'counting-sheep', hour: 25.4 },
      { id: 'baku', hour: 25.8 },
      { id: 'night-parade', hour: 26.3, after: 10 },
      { id: 'zashiki-warashi', hour: 27 },
      { id: 'daidarabotchi', hour: 28 },
      {
        id: 'tsukumogami',
        hour: 28.4,
        say: 'Tools that serve for a hundred years are said to gain a spirit. This one is a light sleeper.',
      },
      {
        id: 'breath',
        hour: 28.8,
        home: true,
        say: 'Press and hold the glass to fog it, and draw in it with a finger. It fades, as it should.',
      },
      { id: 'makers-mark', hour: 29.2 },
      { id: 'kintsugi', hour: 29.6, home: true },
      { id: 'teru-teru-bozu', hour: 30.4 },
      { id: 'first-dream', hour: 31.2 },
      { id: 'koi', hour: 32 },
      { id: 'kasa-jizo', hour: 33, after: 9 }, // first the hats, then the thanks
      { id: 'black-sheep', hour: 34.5 },
      { id: 'sheep-kanji', hour: 36, after: 6 },
      { id: 'hour-of-sheep', hour: 38 },
      { id: 'kamaitachi', hour: 39 },
      { id: 'woodblock', hour: 40 },
      { id: 'say-the-word', hour: 42.2, home: true, after: 12 }, // a name takes a while to write
    ],
  },
];
/** What belongs to the turn of the year, and can be seen only once it has turned. */
export const NEW_YEAR = {
  id: 'new-year',
  name: 'New Year',
  minutes: 2,
  stops: [
    { id: 'passing-reins' },
    { id: 'hundred-eight-bells', after: 9 },
    { id: 'hatsuhinode', after: 12 }, // the sun is not quite up when it is found
    { id: 'treasure-ship', after: 20 }, // the camera goes along with it for a while
  ],
};
/** Every walk ends with a wish, and a wish has a stamp of its own. */
export const WISH = 'blossom-princess';

/** 1, 2, 3, or 4 for the stamps of the New Year alone. */
export const levelOf = (id) => (id === NEW_YEAR.id ? 4 : LENGTHS.findIndex((l) => l.id === id) + 1);
const parts = (level, turned) => (level === 4 ? [NEW_YEAR] : [...LENGTHS.slice(0, level), ...(turned && level === 3 ? [NEW_YEAR] : [])]);

export const stopsOf = (level, turned = false) => parts(level, turned).flatMap((l) => l.stops);
/** How many stamps a walk of that length brings, the one for the wish included. */
export const stampsOf = (level, turned = false) => stopsOf(level, turned).length + (level === 4 ? 0 : 1);
/** What is left of it; `found` has(id). */
export const leftOf = (level, found, turned = false) => stopsOf(level, turned).filter((s) => !found.has(s.id));
/** Minutes for what is left: 2, 5 and 10 for somebody who begins, 3 more after the short one. */
export function minutesOf(level, found, turned = false) {
  let sum = 0,
    before = 0;
  for (const l of parts(level, turned)) {
    const own = l === NEW_YEAR ? l.minutes : l.minutes - before;
    if (l !== NEW_YEAR) before = l.minutes;
    sum += (own * l.stops.filter((s) => !found.has(s.id)).length) / l.stops.length;
  }
  return sum && Math.max(1, Math.round(sum));
}
/** The next longer one that still has something to show, or 0. */
export function longerOf(level, found, turned = false) {
  for (let l = level + 1; l <= LENGTHS.length; l++) if (leftOf(l, found, turned).length) return l;
  return 0;
}
/** Stamps that have to wait for the New Year. */
export const laterOf = (found) => NEW_YEAR.stops.filter((s) => !found.has(s.id)).length;

/** Seconds a stop lasts: until everything has been read, and a little longer than its show. `stamp`: when that was pressed, or null. */
export function lasts({ id, after }, words, stamp) {
  const full = LENGTHS[2].stops.some((s) => s.id === id),
    read = 2.2 + words * 0.31;
  return Math.max(full ? 11.5 : 17, read, stamp == null ? Infinity : stamp + (after ?? (full ? 3.6 : 5)));
}
/** That hour of day, counted on or back by whole days, which lies nearest to `from`. */
export const nearest = (hour, from) => hour + 24 * Math.round((from - hour) / 24);
