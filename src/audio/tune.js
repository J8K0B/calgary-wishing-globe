// The two songs of the music box. Both are old enough to belong to everybody; the setting is this globe's own, for a comb of twenty-five teeth.
//
// "Red River Valley" was sung on the prairies before the railway came, and nobody knows by whom. G major, four quarters, two of them before the first bar.
//   a      From this valley they say you are going     goes up a chord and comes home by steps; the hills give the last two notes back, an octave higher
//   b      we will miss your bright eyes and sweet smile          climbs to the fifth and stays open
//   climb  for they say you are taking the sunshine               from the top, with the one foreign note (F, in the left hand) that leads over to C
//   end    that has brightened our pathway a while                down to the low D, and home
//   echo   the last four notes once more, high up, while the spring gives out
// "Auld Lang Syne", for one minute of the year. The verse is plain; in the chorus the left hand runs and an octave of small teeth joins in.
//
// name:eighths, bar by bar; - is a rest. All three hands of a bar are equally long (tools/sound/check.mjs counts them, and holds the melodies against
// the songs as everybody knows them, written down there a second time in another way).
const RED = {
  right: [
    'D5:2 G5:2',
    // a
    'B5:4 B5:2 A5:2',
    'G5:4 A5:2 G5:2',
    'E5:4 D5:4',
    '-:4 D5:2 G5:2',
    // b
    'B5:4 G5:2 B5:2',
    'D6:4 C6:2 B5:2',
    'A5:8',
    '-:4 D6:2 C6:2',
    // climb
    'B5:4 B5:2 A5:2',
    'G5:4 A5:2 B5:2',
    'D6:4 C6:4',
    '-:4 E5:2 E5:2',
    // end
    'D5:4 F#5:2 G5:2',
    'A5:4 B5:2 A5:2',
    'G5:8',
    '-:8',
  ],
  left: [
    '-:4',
    'G3:2 D4:2 G4:2 D4:2',
    'E4:2 G4:2 B4:2 G4:2',
    'C4:2 G4:2 G3:2 D4:2',
    'G4:1 B4:1 G4:1 D4:1 B3:2 -:2',
    'G3:2 D4:2 G4:2 D4:2',
    'B3:2 G4:2 E4:2 G4:2',
    'D4:1 F#4:1 A4:1 C5:1 D5:1 C5:1 A4:1 F#4:1',
    'D4:2 A4:2 F#4:2 D4:2',
    'G3:1 D4:1 G4:1 B4:1 G4:2 D4:2',
    'G3:1 D4:1 F4:1 B4:1 F4:2 D4:2',
    'C4:1 E4:1 G4:1 C5:1 E5:1 C5:1 G4:1 E4:1',
    'C4:2 G4:2 C4:2 -:2',
    'B3:2 G4:2 D4:2 B4:2',
    'D4:2 F#4:2 C5:2 F#4:2',
    'G3:1 D4:1 G4:1 B4:1 D5:1 B4:1 G4:1 D4:1',
    'G3:4 D4:4',
  ],
  // the hills
  high: { 4: 'E6:2 D6:2 -:4', 8: 'B6:1 A6:3 -:4', 12: 'G6:1 E6:3 -:4', 16: 'A6:2 B6:1 A6:1 G6:4' },
};
const AULD = {
  right: [
    'D5:2',
    'G5:3 G5:1 G5:2 B5:2',
    'A5:3 G5:1 A5:2 B5:2',
    'G5:3 G5:1 B5:2 D6:2',
    'E6:6 E6:2',
    'D6:3 B5:1 B5:2 G5:2',
    'A5:3 G5:1 A5:2 B5:2',
    'G5:3 E5:1 E5:2 D5:2',
    'G5:6 E6:2',
    // chorus
    'D6:3 B5:1 B5:2 G5:2',
    'A5:3 G5:1 A5:2 E6:2',
    'D6:3 B5:1 B5:2 D6:2',
    'E6:6 E6:2',
    'D6:3 B5:1 B5:2 G5:2',
    'A5:3 G5:1 A5:2 B5:2',
    'G5:3 E5:1 E5:2 D5:2',
    'G5:8',
  ],
  left: [
    '-:2',
    'G3:2 D4:2 G4:2 D4:2',
    'A3:2 D4:2 F#4:2 C5:2',
    'B3:2 D4:2 G4:2 F4:2',
    'C4:1 E4:1 G4:1 C5:1 G4:2 E4:2',
    'B3:2 D4:2 G4:2 D4:2',
    'A3:2 D4:2 F#4:2 D4:2',
    'E4:2 G4:2 D4:2 F#4:2',
    'G3:1 D4:1 G4:1 B4:1 D5:2 G4:2',
    'G3:1 D4:1 G4:1 B4:1 G3:1 D4:1 G4:1 B4:1',
    'A3:1 D4:1 F#4:1 C5:1 A3:1 D4:1 F#4:1 C5:1',
    'B3:1 D4:1 G4:1 B4:1 B3:1 F4:1 G4:1 B4:1',
    'C4:1 E4:1 G4:1 C5:1 E5:1 C5:1 G4:1 E4:1',
    'B3:1 D4:1 G4:1 B4:1 G3:1 D4:1 G4:1 B4:1',
    'A3:1 D4:1 F#4:1 C5:1 D4:1 F#4:1 A4:1 C5:1',
    'E4:1 G4:1 B4:1 G4:1 D4:1 F#4:1 C5:1 F#4:1',
    'G3:1 D4:1 G4:1 B4:1 D5:4',
  ],
  high: {
    4: '-:2 G6:4 -:2',
    8: '-:2 D6:1 G6:1 B6:2 -:2',
    9: 'D7:3 B6:1 B6:2 G6:2',
    10: 'A6:3 G6:1 A6:2 -:2',
    11: 'D7:3 B6:1 B6:2 D7:2',
    12: '-:2 G6:1 B6:1 G6:2 -:2',
    16: '-:4 D6:1 G6:3',
  },
};
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (name) => {
  const [, n, sharp, o] = /^([A-G])(#?)(\d)$/.exec(name);
  return STEP[n] + (sharp ? 1 : 0) + 12 * (Number(o) + 1);
};
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);

const read = (text) => text.split(' ').map((s) => [s.split(':')[0], Number(s.split(':')[1])]),
  long = (text) => read(text).reduce((n, [, e]) => n + e, 0);
/** A song, ready to play. pace: seconds for an eighth while the spring is fresh. tired(u): how much slower it has become, u 0..1 of the way.
 *    bars     the eighth at which each bar begins, and where the last one ends        lengths   of each hand in each bar, for the check
 *    notes    in order: { bar, eighth (from the start), long (in eighths), name, midi, hand: 'right' | 'left' | 'high' }
 *    when(e)  seconds after the first note at which eighth number e sounds; fractions are allowed        length   until the last tooth has rung out */
function song({ right, left, high }, pace, tired) {
  const bars = [0];
  for (const bar of right) bars.push(bars[bars.length - 1] + long(bar));
  const all = bars[bars.length - 1],
    lengths = right.map((bar, b) => [bar, left[b], high[b]].filter(Boolean).map(long)),
    hand = (name, bar, b) => {
      let e = bars[b];
      return read(bar).flatMap(([n, len]) => {
        const note = n === '-' ? [] : [{ bar: b, eighth: e, long: len, name: n, midi: midi(n), hand: name }];
        e += len;
        return note;
      });
    },
    notes = [
      ...right.flatMap((bar, b) => hand('right', bar, b)),
      ...left.flatMap((bar, b) => hand('left', bar, b)),
      ...Object.entries(high).flatMap(([b, bar]) => hand('high', bar, Number(b))),
    ].sort((a, b) => a.eighth - b.eighth || a.midi - b.midi);
  // the governor is a little fan that brakes itself on the air. It keeps the pace, more or less, while there is tension left
  const times = [0];
  for (let e = 0; e < all + 8; e++)
    times.push(times[e] + pace * tired(e / all) * (1 + 0.012 * Math.sin(e * 1.93) + 0.009 * Math.sin(e * 0.71 + 1)));
  const when = (e) => {
    const i = Math.min(times.length - 2, Math.max(0, Math.floor(e)));
    return times[i] + (times[i + 1] - times[i]) * (e - i);
  };
  return { bars, lengths, notes, pace, when, all, length: when(notes[notes.length - 1].eighth) + 3.2 };
}
export const SONGS = {
  'musicbox.tune': song(RED, 0.33, (u) => 1 + 0.05 * u + 0.6 * Math.max(0, (u - 0.82) / 0.18) ** 2.2),
  'musicbox.auld': song(AULD, 0.335, (u) => 1 + 0.03 * u + 0.45 * Math.max(0, (u - 0.86) / 0.14) ** 2),
};
const TUNE = SONGS['musicbox.tune'];

/** Pieces of "Red River Valley" for other occasions: from this eighth up to that one, and whose hands. */
export const PHRASES = {
  a: [0, 32],
  b: [32, 64],
  climb: [64, 96],
  end: [96, 124],
  echo: [124, 132, 'high'],
  rest: [32, 132], //  all that follows the first line
  motto: [0, 5], // From this valley
};
/** The notes of a phrase. hands: 'right' (the melody) or 'both'. */
export const notesOf = (name, hands = 'right') => {
  const [from, to, only] = PHRASES[name] || PHRASES.motto;
  return TUNE.notes.filter((n) => n.eighth >= from && n.eighth < to && (hands === 'both' || n.hand === (only || 'right')));
};
/** A phrase as calls for ctx.audio.play('musicbox.note', { rate, delay }): the box's single note is an A (880 Hz), so rate is the interval from it.
 *  hands: 'both' | 'right'; shift in semitones; pace 1 as in the tune, larger is slower. */
export function phrase(name, { hands = 'right', shift = 0, pace = 1 } = {}) {
  const list = notesOf(PHRASES[name] ? name : 'a', hands),
    from = list[0].eighth;
  return list.map((n) => ({
    delay: (n.eighth - from) * TUNE.pace * pace,
    rate: 2 ** ((n.midi + shift - 81) / 12),
    gain: { right: 0.85, left: 0.55, high: 0.5 }[n.hand],
    name: n.name,
  }));
}

// ---- the comb
/** Seven teeth stand in for the twenty-five of the comb: each is filed for its own note and lends itself to its neighbours, three steps away at most. */
export const TEETH = ['A3', 'E4', 'B4', 'G5', 'C6', 'G6', 'D7'].map((name) => ({ name, midi: midi(name), id: `~tooth.${name}` }));
export const toothFor = (m) => {
  let best = TEETH[0];
  for (const t of TEETH) if (Math.abs(t.midi - m) < Math.abs(best.midi - m)) best = t;
  return { id: best.id, rate: 2 ** ((m - best.midi) / 12) };
};
/** The notes this comb has, from the lowest. Both songs share it. */
export const COMB = [...new Set(Object.values(SONGS).flatMap((s) => s.notes.map((n) => n.midi)))].sort((a, b) => a - b);
/** How far each note of this one comb is off, in cents, and how it was filed: fixed, because it is always the same comb. */
export const FILED = Object.fromEntries(
  COMB.map((m) => {
    const h = Math.sin(m * 12.9898) * 43758.5453,
      q = h - Math.floor(h),
      p = (q * 7.31) % 1;
    return [m, { cents: (q - 0.5) * 11, level: 0.86 + 0.28 * p }];
  }),
);
