// The tune of the music box: "Yuki no hitsuji" (雪の羊), sheep in the snow. Written for this globe.
//
// Mode: the "in" scale on D, as koto and shamisen players use it: the sixth step is C on the way up and B flat on the way down.
//   D E♭ G A C D  /  D B♭ A G E♭ D        with D, G and A as the notes that carry weight
// Metre: 6/8, long-short, long-short: the canter of a horse, which the second phrase smooths into a cradle.
//
//   a   | A . C  D . .  | D B♭ A  G . . | E♭ . G  A . G | D . . . . . |    a question that climbs a fourth and comes home by steps
//   b   | D . E♭ D . .  | A . C  A . .  | G . B♭ A . G  | A . . . . . |    a sigh, the same sigh lower, and left open
//   k   | . . . B♭ A G  | A . . . . . |                                    the end of it, an octave up and very soft: kodama, the echo
//   a'  as a, the left hand fuller
//   b'  | D . E♭ G . .  | G E♭ D  B♭ . . | E♭ . G  A . G | D . . . . . |    this time it climbs to the top, and rhymes with a
//   k'  | . . . A . C   | D               |                                 the first three notes once more, high up, while the spring gives out
//
// Checked against tunes it must not be (Sakura Sakura, Haru no Umi, Tooryanse, the Edo lullaby, Kimigayo): tools/sound/check.mjs slides each of them along
// this one, in every key and at every place. An earlier second phrase shared seven notes with Sakura and was written anew; what is left in
// common is a run of four notes at most, which is the small change of the scale.
const RIGHT = [
  // a
  'A5:2 C6:1 D6:3',
  'D6:1 Bb5:1 A5:1 G5:3',
  'Eb5:2 G5:1 A5:2 G5:1',
  'D5:6',
  // b
  'D6:2 Eb6:1 D6:3',
  'A5:2 C6:1 A5:3',
  'G5:2 Bb5:1 A5:2 G5:1',
  'A5:6',
  // k
  '-:3 Bb6:1 A6:1 G6:1',
  'A6:6',
  // a'
  'A5:2 C6:1 D6:3',
  'D6:1 Bb5:1 A5:1 G5:3',
  'Eb5:2 G5:1 A5:1 Bb5:1 G5:1',
  'D5:6',
  // b'
  'D6:2 Eb6:1 G6:3',
  'G6:1 Eb6:1 D6:1 Bb5:3',
  'Eb5:2 G5:1 A5:2 G5:1',
  'D5:6',
  // k'
  '-:3 A6:2 C7:1',
  'D7:6',
];
const LEFT = [
  'D4:3 A4:3',
  'G4:3 -:3',
  'C4:3 G4:3',
  'D4:2 A4:2 D5:2',
  'G4:3 -:3',
  'D4:3 A4:3',
  'Eb4:3 Bb4:3',
  'D4:2 A4:2 D5:2',
  'G4:6',
  'D5:3 -:3',
  'D4:2 A4:1 D5:3',
  'G4:2 Bb4:1 D5:3',
  'C4:2 G4:1 C5:3',
  'D4:2 A4:2 D5:2',
  'G4:3 Bb4:3',
  'Eb4:3 -:3',
  'C4:3 G4:3',
  'D4:2 A4:4',
  'G4:6',
  '-:6',
];
const STEP = { C: 0, D: 2, Eb: 3, F: 5, G: 7, A: 9, Bb: 10, B: 11 };
export const midi = (name) => {
  const [, n, o] = /^([A-G]b?)(\d)$/.exec(name);
  return STEP[n] + 12 * (Number(o) + 1);
};
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);

const read = (bars, hand) =>
  bars.flatMap((bar, b) => {
    let e = b * 6;
    return bar
      .split(' ')
      .map((s) => {
        const [name, len] = s.split(':'),
          note = name === '-' ? null : { bar: b, eighth: e, long: Number(len), name, midi: midi(name), hand };
        e += Number(len);
        return note;
      })
      .filter(Boolean);
  });
export const BARS = RIGHT.length;
/** Every note in order: { bar, eighth (from the start), long (in eighths), name, midi, hand: 'right' | 'left' }. */
export const NOTES = [...read(RIGHT, 'right'), ...read(LEFT, 'left')].sort((a, b) => a.eighth - b.eighth || a.midi - b.midi);

// The spring: a governor keeps the pace while there is tension left, and gives up at the end. Seconds from the start for an eighth.
export const PACE = 0.352; // seconds for an eighth at full tension: a dotted quarter of 57 beats a minute
const slack = (e) => {
  const u = e / (BARS * 6);
  return 1 + 0.05 * u + 0.62 * Math.max(0, (u - 0.8) / 0.2) ** 2.4;
};
const TIMES = (() => {
  const t = [0];
  for (let e = 0; e < BARS * 6 + 6; e++) t.push(t[e] + PACE * slack(e));
  return t;
})();
/** When, in seconds after the first note, eighth number e sounds. Fractions are allowed. */
export const when = (e) => {
  const i = Math.min(TIMES.length - 2, Math.floor(e));
  return TIMES[i] + (TIMES[i + 1] - TIMES[i]) * (e - i);
};
export const LENGTH = when((BARS - 1) * 6) + 3.2; // the last tooth rings

/** Pieces of the tune for other occasions: first and last bar, counted from 0. */
export const PHRASES = { a: [0, 3], b: [4, 7], echo: [8, 9], climb: [14, 17], end: [18, 19], motto: [0, 0] };
/** A phrase as calls for ctx.audio.play('musicbox.note', { rate, delay }): the box's single note is an A (880 Hz), so rate is the interval from it.
 *  hands: 'both' | 'right'; shift in semitones; pace 1 as in the tune, larger is slower. */
export function phrase(name, { hands = 'right', shift = 0, pace = 1 } = {}) {
  const [from, to] = PHRASES[name] || PHRASES.a;
  return NOTES.filter((n) => n.bar >= from && n.bar <= to && (hands === 'both' || n.hand === 'right')).map((n) => ({
    delay: (n.eighth - from * 6) * PACE * pace,
    rate: 2 ** ((n.midi + shift - 81) / 12),
    gain: n.hand === 'left' ? 0.55 : 0.85,
    name: n.name,
  }));
}

// ---- the comb
/** Seven teeth stand in for the twenty of the comb: each is filed for its own note and lends itself to its neighbours. */
export const TEETH = ['D4', 'A4', 'D5', 'A5', 'D6', 'A6', 'D7'].map((name) => ({ name, midi: midi(name), id: `~tooth.${name}` }));
export const toothFor = (m) => {
  let best = TEETH[0];
  for (const t of TEETH) if (Math.abs(t.midi - m) < Math.abs(best.midi - m)) best = t;
  return { id: best.id, rate: 2 ** ((m - best.midi) / 12) };
};
/** How far each note of this one comb is off, in cents, and how it was filed: fixed, because it is always the same comb. */
export const FILED = (() => {
  const out = {};
  [...new Set(NOTES.map((n) => n.midi))].forEach((m) => {
    const h = Math.sin(m * 12.9898) * 43758.5453,
      q = h - Math.floor(h),
      p = (q * 7.31) % 1;
    out[m] = { cents: (q - 0.5) * 11, level: 0.86 + 0.28 * p };
  });
  return out;
})();
