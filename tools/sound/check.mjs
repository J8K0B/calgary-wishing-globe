// node tools/sound/check.mjs      What can be checked without ears: every sound can be made, twice, differently; none of them clicks, clips, hums on after its end or
// carries a constant pressure; the loops close without a seam; and the tune of the music box is its own.
import { cook, NAMES, RECIPES } from '../../src/audio/recipes/cook.js';
import { TABLE, LOOPS, FIRST } from '../../src/audio/table.js';
import { loudness } from '../../src/audio/recipes/dsp.js';
import { NOTES, LENGTH, TEETH, toothFor } from '../../src/audio/tune.js';

const faults = [],
  fault = (name, text) => faults.push(`${name}: ${text}`),
  RATE = 48000;
let work = 0;
for (const name of Object.keys(TABLE)) {
  if (!RECIPES[name] && !LOOPS[name] && !name.startsWith('musicbox.')) fault(name, 'has no recipe');
  if (TABLE[name][1] === undefined) fault(name, 'has no caption (null means none)');
}
for (const name of [
  ...FIRST,
  ...TEETH.map((t) => t.id),
  ...Object.values(LOOPS)
    .flat()
    .map(([n]) => n),
])
  if (!RECIPES[name]) fault(name, 'is asked for but has no recipe');
for (const name of NAMES) {
  if (!name.startsWith('~') && !TABLE[name]) fault(name, 'is not in the table');
  const t0 = performance.now(),
    a = cook(name, 11, RATE);
  work += performance.now() - t0;
  const b = cook(name, 4242, RATE),
    x = a.channels[0],
    n = x.length,
    loop =
      Object.values(LOOPS)
        .flat()
        .some(([l]) => l === name) || name === '~works',
    echo = name.startsWith('~ir');
  let peak = 0,
    sum = 0,
    same = true;
  for (const c of a.channels)
    for (let i = 0; i < n; i++) {
      const v = c[i];
      if (!Number.isFinite(v)) {
        fault(name, `is not a number at ${i}`);
        break;
      }
      peak = Math.max(peak, Math.abs(v));
      sum += v;
    }
  for (let i = 0; i < Math.min(n, b.channels[0].length); i++)
    if (x[i] !== b.channels[0][i]) {
      same = false;
      break;
    }
  if (same) fault(name, 'is the same with another seed');
  if (echo) continue;
  if (peak > 1.6) fault(name, `peaks at ${peak.toFixed(2)}`);
  if (Math.abs(sum / n) > 0.002) fault(name, `leans to one side by ${(sum / n).toFixed(4)}`);
  if (Math.abs(loudness(a.channels, a.rate) + 20) > 0.5) fault(name, `is not at -20 LUFS`);
  if (loop) {
    const jump = Math.abs(x[0] - x[n - 1]);
    let usual = 0;
    for (let i = 1; i < n; i++) usual += (x[i] - x[i - 1]) ** 2;
    if (jump > 8 * Math.sqrt(usual / n)) fault(name, `has a seam (${(jump / Math.sqrt(usual / n)).toFixed(1)} times a usual step)`);
  } else {
    for (const c of a.channels)
      if (Math.abs(c[0]) > 0.02 * peak || Math.abs(c[n - 1]) > 0.002 * peak) fault(name, 'starts or ends with a click');
  }
}

// The tune. Well-known melodies are slid along it in every key and at every place; printed is the longest run of equal steps, with the rhythm and without. They are written
// down from memory: the first and the last are sure, the others are their opening bars as well as they are remembered. Runs of up to four steps are the small change of the scale.
const M = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 },
  read = (s) =>
    s
      .trim()
      .split(/\s+/)
      .map((x) => {
        const [, n, a, o, l] = /^([A-G])([b#]?)(\d):?([\d.]*)$/.exec(x);
        return { midi: M[n] + (a === 'b' ? -1 : a === '#' ? 1 : 0) + 12 * (Number(o) + 1), long: Number(l) || 1 };
      });
const KNOWN = {
  'Sakura Sakura':
    'A4 A4 B4:2 A4 A4 B4:2 A4 B4 C5 B4 A4 B4:.5 A4:.5 F4:2 E4 C4 E4 F4 E4 E4:.5 C4:.5 B3:2 A4 B4 C5 B4 A4 B4:.5 A4:.5 F4:2 E4 C4 E4 F4 E4 E4:.5 C4:.5 B3:2 A4 A4 B4:2 A4 A4 B4:2 E4 F4 B4:.5 A4:.5 F4 E4:4',
  'Haru no Umi (opening)': 'D5:3 E5 D5 B4 A4:2 G4 A4 B4:3 A4 G4 E4 D4:4 D4 G4 A4 B4 D5 B4 A4 G4 E4 G4 A4 B4 D5 E5 D5 B4',
  'Tooryanse (opening)': 'A4 A4 G4 A4:2 G4:.5 E4:.5 D4 E4 G4 G4 A4 G4 E4 D4 E4 E4 A4 A4 A4 G4 A4 C5 A4 G4 E4 G4 A4 G4 E4 D4 E4:2',
  'Edo lullaby (opening)': 'A4 A4 Bb4 A4 F4 D4 E4:2 F4 A4 Bb4 A4 F4 E4 D4:3 D5 D5 C5 A4 Bb4 A4 F4 A4 Bb4 A4 F4 E4 D4:3',
  Kimigayo:
    'D4:2 C4:2 D4:2 E4:2 G4:2 E4:2 D4:4 E4:2 G4:2 A4:2 G4 A4 D5:2 B4:2 A4:2 G4:2 E4:2 G4:2 A4:4 D5:2 C5:2 D5:4 E4:2 G4:2 A4:2 G4:2 E4:3 G4 D4:4 A4:2 C5:2 D5:4 C5:2 D5:2 A4:2 G4:2 A4:2 G4 E4 D4:4',
};
const mine = NOTES.filter((n) => n.hand === 'right'),
  steps = (x) => x.slice(1).map((n, i) => ({ d: n.midi - x[i].midi, r: n.long / x[i].long })),
  A = steps(mine);
const run = (a, b, same) => {
  let best = 0,
    at = 0;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      let k = 0;
      while (i + k < a.length && j + k < b.length && same(a[i + k], b[j + k])) k++;
      if (k > best) {
        best = k;
        at = i;
      }
    }
  return [best, at];
};
for (const [name, text] of Object.entries(KNOWN)) {
  const B = steps(read(text)),
    [p, i] = run(A, B, (x, y) => x.d === y.d),
    [q] = run(A, B, (x, y) => x.d === y.d && Math.abs(x.r - y.r) < 0.01);
  if (p > 4) fault('tune', `shares ${p} steps with ${name}`);
  console.log(
    `tune: ${p} equal steps with ${name} (${mine
      .slice(i, i + p + 1)
      .map((n) => n.name)
      .join(' ')}), ${q} with the rhythm`,
  );
}
if (LENGTH < 42 || LENGTH > 48) fault('tune', `lasts ${LENGTH.toFixed(1)} s`);
for (const n of NOTES) {
  const { rate } = toothFor(n.midi);
  if (rate < 0.7 || rate > 1.42) fault('tune', `${n.name} is too far from its tooth`);
}
console.log(
  `${NAMES.length} recipes made in ${(work / 1000).toFixed(1)} s, ${Object.keys(TABLE).length} names in the table, the tune lasts ${LENGTH.toFixed(1)} s`,
);
if (faults.length) {
  console.error(faults.join('\n'));
  process.exitCode = 1;
} else console.log('all is well');
