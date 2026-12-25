// node tools/sound/check.mjs      What can be checked without ears: every sound can be made, twice, differently; none of them clicks, clips, hums on after its end or
// carries a constant pressure; the loops close without a seam; a few sounds that matter do what they should, in the right order; and the music box plays the two songs
// everybody knows: note for note, each of them measured in the finished music.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cook, NAMES, RECIPES } from '../../src/audio/recipes/cook.js';
import { ALSO, FIRST, LOOPS, NOW_AND_THEN, TABLE } from '../../src/audio/table.js';
import { loudness, sift } from '../../src/audio/recipes/dsp.js';
import { COMB, FILED, PHRASES, SONGS, TEETH, hz, notesOf, phrase, toothFor } from '../../src/audio/tune.js';

const RATE = 48000,
  THREADS = 4,
  faults = [],
  fault = (name, text) => faults.push(`${name}: ${text}`),
  parts = Object.values(LOOPS)
    .flat()
    .map(([n]) => n),
  { PI, abs, cos, hypot, log2, max, min, round, sin, sqrt } = Math;

/** One sound, made twice. */
function look(name) {
  const t0 = performance.now(),
    a = cook(name, 11, RATE),
    ms = performance.now() - t0,
    b = cook(name, 4242, RATE),
    x = a.channels[0],
    n = x.length,
    loop = parts.includes(name) || name === '~works';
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
      peak = max(peak, abs(v));
      sum += v;
    }
  for (let i = 0; i < min(n, b.channels[0].length); i++)
    if (x[i] !== b.channels[0][i]) {
      same = false;
      break;
    }
  if (same) fault(name, 'is the same with another seed');
  if (name.startsWith('~ir')) return ms;
  if (peak > 1.6) fault(name, `peaks at ${peak.toFixed(2)}`);
  if (abs(sum / n) > 0.002) fault(name, `leans to one side by ${(sum / n).toFixed(4)}`);
  if (abs(loudness(a.channels, a.rate) + 20) > 0.5) fault(name, `is not at -20 LUFS`);
  if (loop) {
    const jump = abs(x[0] - x[n - 1]);
    let usual = 0;
    for (let i = 1; i < n; i++) usual += (x[i] - x[i - 1]) ** 2;
    if (jump > 8 * sqrt(usual / n)) fault(name, `has a seam (${(jump / sqrt(usual / n)).toFixed(1)} times a usual step)`);
  } else
    for (const c of a.channels) if (abs(c[0]) > 0.02 * peak || abs(c[n - 1]) > 0.002 * peak) fault(name, 'starts or ends with a click');
  return ms;
}

if (!isMainThread) {
  let work = 0;
  NAMES.forEach((name, i) => {
    if (i % THREADS !== workerData) return;
    try {
      work += look(name);
    } catch (e) {
      fault(name, String(e?.stack || e));
    }
  });
  parentPort.postMessage({ faults, work });
} else await main();

async function main() {
  // ---- the list and the recipes belong together
  for (const name of Object.keys(TABLE)) {
    if (!RECIPES[name] && !LOOPS[name] && !name.startsWith('musicbox.')) fault(name, 'has no recipe');
    if (TABLE[name][1] === undefined) fault(name, 'has no caption (null means none)');
    else if (/[—–]|[^\x20-\x7e“”’]/.test(TABLE[name][1] || '')) fault(name, `is written with a strange character: ${TABLE[name][1]}`);
  }
  for (const name of NAMES) if (!name.startsWith('~') && !TABLE[name]) fault(name, 'is not in the table');
  for (const [other, name] of Object.entries(ALSO)) if (!TABLE[name] || TABLE[other]) fault(other, 'is a bad second name');
  for (const name of [...FIRST, ...parts, ...TEETH.map((t) => t.id), ...Object.values(NOW_AND_THEN).flatMap(([l]) => l)])
    if (!RECIPES[name]) fault(name, 'is asked for but has no recipe');
  const work = (
    await Promise.all(
      Array.from(
        { length: THREADS },
        (_, k) =>
          new Promise((ok, no) => {
            const t = new Worker(new URL(import.meta.url), { workerData: k });
            t.on('message', (m) => ok(m));
            t.on('error', no);
          }),
      ),
    )
  ).reduce((n, m) => {
    faults.push(...m.faults);
    return n + m.work;
  }, 0);

  character();
  const told = music();
  console.log(`${NAMES.length} recipes made in ${(work / 1000).toFixed(1)} s, ${Object.keys(TABLE).length} names in the table; ${told}`);
  if (faults.length) {
    console.error(faults.join('\n'));
    process.exitCode = 1;
  } else console.log('all is well');
}

/** How strong one pitch is between two moments. */
function strength(x, rate, f, from, to) {
  const a = max(0, round(from * rate)),
    n = min(x.length, round(to * rate)) - a,
    w = (2 * PI * f) / rate;
  let re = 0,
    im = 0;
  for (let i = 0; i < n; i++) {
    const v = x[a + i] * (0.5 - 0.5 * cos((2 * PI * i) / n));
    re += v * cos(w * i);
    im += v * sin(w * i);
  }
  return hypot(re, im) / n;
}
/** The pitch near f, in Hz: the strongest within `cents` on both sides. */
function pitch(x, rate, f, from, to, cents = 60) {
  let best = 0,
    at = f;
  for (let c = -cents; c <= cents; c += 2) {
    const g = f * 2 ** (c / 1200),
      s = strength(x, rate, g, from, to);
    if (s > best) {
      best = s;
      at = g;
    }
  }
  return at;
}

// ---- the ones that were asked for by name
function character() {
  const open = (name) => {
      const { channels, rate } = cook(name, 5, RATE),
        x = Float32Array.from(channels[0], (v, i) => (v + (channels[1] ?? channels[0])[i]) / 2);
      return { x, rate };
    },
    level = ({ x, rate }, from, to) => {
      let s = 0;
      const a = round(from * rate),
        b = min(x.length, round(to * rate));
      for (let i = a; i < b; i++) s += x[i] ** 2;
      return 10 * Math.log10(s / (b - a) + 1e-12);
    },
    band = ({ x, rate }, low, high) => ({ x: sift(sift(x.slice(), rate, 'hp', low), rate, 'lp', high), rate });

  // the goal horn: three pipes at once, each of them doubled and not quite in tune, so that it beats; for three seconds, and then the hall
  const horn = open('goal.horn'),
    beats = [174.6, 220, 261.6].map((f) => {
      const way = [];
      for (let t = 0.5; t < 2.7; t += 0.1) way.push(strength(horn.x, horn.rate, f, t, t + 0.25));
      if (max(...way) < 0.004) fault('goal.horn', `has no pipe at ${f} Hz`);
      return max(...way) / min(...way);
    });
  if (max(...beats) < 1.3) fault('goal.horn', `stands still: its pipes do not beat (${beats.map((b) => b.toFixed(2))})`);
  if (level(horn, 2.6, 2.9) < level(horn, 0.6, 0.9) - 3) fault('goal.horn', 'runs out of breath');
  if (level(horn, 3.6, 3.9) > level(horn, 2.6, 2.9) - 6) fault('goal.horn', 'does not stop');
  if (level(horn, 3.6, 3.9) < level(horn, 2.6, 2.9) - 34) fault('goal.horn', 'gets no answer from the hall');

  // the flame on the Tower: a hiss, then a whump that is felt (as much below 90 Hz as in the middle, not only a roar), and then it settles
  const flame = open('flame'),
    deep = band(flame, 28, 90),
    mid = band(flame, 160, 800),
    air = band(flame, 1800, 9000);
  if (level(air, 0.15, 0.4) < level(mid, 0.15, 0.4)) fault('flame', 'does not begin with a hiss');
  if (level(flame, 0.56, 0.76) < level(flame, 0.15, 0.4) + 12) fault('flame', 'does not catch');
  if (level(deep, 0.56, 0.76) < level(mid, 0.56, 0.76) - 5) fault('flame', 'does not go whump');
  if (level(flame, 1.9, 2.3) > level(flame, 0.56, 0.76) - 6) fault('flame', 'does not settle');

  // the lift goes up
  const lift = open('lift'),
    note = (at) => {
      let best = 0,
        f = 0;
      for (let g = 90; g < 320; g *= 1.01) {
        const s = strength(lift.x, lift.rate, g, at - 0.15, at + 0.15);
        if (s > best) [best, f] = [s, g];
      }
      return f;
    };
  if (!(note(1.6) > note(0.3) * 1.3)) fault('lift', 'does not rise');
}

// ---- the songs, as everybody knows them: steps of the major scale with , below and ' above, and quarters. Written down apart from src/audio/tune.js, so that a slip
// of the pen in one of them shows.
function music() {
  const KNOWN = {
      'musicbox.tune': `5,1 11 | 32 31 21 | 12 21 11 | 6,2 5,2 | -2 5,1 11 | 32 11 31 | 52 41 31 | 24 | -2 51 41 | 32 31 21 | 12 21 31 | 52 42 | -2 6,1 6,1 |
        5,2 7,1 11 | 22 31 21 | 14 | -4`,
      'musicbox.auld': `5,1 | 11.5 1.5 11 31 | 21.5 1.5 21 31 | 11.5 1.5 31 51 | 63 61 | 51.5 3.5 31 11 | 21.5 1.5 21 31 | 11.5 6,.5 6,1 5,1 | 13 61 |
        51.5 3.5 31 11 | 21.5 1.5 21 61 | 51.5 3.5 31 51 | 63 61 | 51.5 3.5 31 11 | 21.5 1.5 21 31 | 11.5 6,.5 6,1 5,1 | 14`,
    },
    SCALE = [0, 2, 4, 5, 7, 9, 11],
    told = [];
  if (COMB.length > 30) fault('comb', `has ${COMB.length} teeth`);
  const teeth = Object.fromEntries(TEETH.map((t) => [t.id, cook(t.id, 7, RATE)]));
  let worst = 0;
  for (const m of COMB) {
    const { id, rate } = toothFor(m),
      t = teeth[id],
      f = (hz(m) / rate) * 2 ** (-FILED[m].cents / 1200);
    if (rate < 0.8 || rate > 1.25) fault('comb', `${m} is too far from its tooth`);
    const off = 1200 * log2((pitch(t.channels[0], t.rate, f, 0.06, 0.9) * rate * 2 ** (FILED[m].cents / 1200)) / hz(m));
    worst = max(worst, abs(off));
    if (abs(off) > 9) fault('comb', `the tooth for ${hz(m).toFixed(1)} Hz is off by ${off.toFixed(0)} cents`);
  }
  for (const [name, song] of Object.entries(SONGS)) {
    const { notes, bars, lengths, when, length } = song;
    lengths.forEach((l, b) => {
      if (new Set(l).size > 1) fault(name, `the hands of bar ${b} are not equally long: ${l}`);
    });
    if (length < 42 || length > 48) fault(name, `lasts ${length.toFixed(1)} s`); // the key on the base turns for as long
    // on paper
    let e = 0;
    const want = KNOWN[name]
        .split(/[|\s]+/)
        .filter(Boolean)
        .flatMap((s) => {
          const [, step, down, long] = /^([1-7-])(,?)([\d.]+)$/.exec(s),
            at = e;
          e += 2 * Number(long);
          return step === '-' ? [] : [{ eighth: at, long: 2 * Number(long), midi: 79 + SCALE[step - 1] - (down ? 12 : 0) }];
        }),
      mine = notes.filter((n) => n.hand === 'right');
    if (e !== song.all) fault(name, `is ${song.all} eighths long, not ${e}`);
    want.forEach((w, i) => {
      const n = mine[i];
      if (!n || n.midi !== w.midi || n.eighth !== w.eighth || n.long !== w.long)
        fault(name, `note ${i + 1} is ${n?.name}:${n?.long} at ${n?.eighth}, not ${w.midi}:${w.long} at ${w.eighth}`);
    });
    if (mine.length !== want.length) fault(name, `has ${mine.length} notes, not ${want.length}`);
    notes.forEach((a, i) => {
      for (let j = i + 1; j < notes.length && notes[j].eighth === a.eighth; j++)
        if (notes[j].midi === a.midi) fault(name, `one tooth is plucked twice at ${a.eighth}`);
    });
    // in the air: all of it is played into one long tape, and every note of the melody has to be the strongest of its neighbourhood when its turn comes
    const rate = 24000,
      x = new Float32Array(Math.ceil((length + 1) * rate)),
      last = new Map();
    for (const n of notes) {
      const { id, rate: k } = toothFor(n.midi),
        t = teeth[id],
        step = (t.rate * k * 2 ** (FILED[n.midi].cents / 1200)) / rate,
        from = round(when(n.eighth) * rate),
        src = t.channels[0],
        a = { right: 0.86, left: 0.5, high: 0.4 }[n.hand];
      const old = last.get(n.midi);
      if (old) for (let i = from; i < min(x.length, old.from + old.y.length); i++) x[i] -= old.y[i - old.from]; // the damper
      const y = new Float32Array(Math.floor(src.length / step) - 1);
      for (let i = 0; i < y.length; i++) {
        const p = i * step,
          j = Math.floor(p);
        y[i] = a * (src[j] + (src[j + 1] - src[j]) * (p - j));
      }
      for (let i = 0; i < y.length && from + i < x.length; i++) x[from + i] += y[i];
      last.set(n.midi, { from, y });
    }
    let heard = 0,
      far = 0;
    for (const n of mine) {
      const from = when(n.eighth) + 0.03,
        to = min(when(n.eighth + n.long), from + 0.5),
        s = [-2, -1, 0, 1, 2].map((d) => strength(x, rate, hz(n.midi + d), from, to)),
        f = pitch(x, rate, hz(n.midi), from, to, 40),
        off = 1200 * log2(f / hz(n.midi));
      far = max(far, abs(off));
      if (s[2] >= max(...s) * 0.999 && abs(off) < 15) heard++;
      else
        fault(
          name,
          `${n.name} at ${when(n.eighth).toFixed(1)} s is not what one hears (${s.map((v) => v.toFixed(3)).join(' ')}, ${off.toFixed(0)} cents)`,
        );
    }
    told.push(
      `${name} lasts ${length.toFixed(1)} s, ${notes.length} notes in ${bars.length - 1} bars, ${heard} of ${mine.length} of the melody heard within ${far.toFixed(0)} cents`,
    );
  }
  for (const p of Object.keys(PHRASES)) {
    const l = phrase(p);
    if (l.length < 3 || l[0].delay !== 0 || l.length !== notesOf(p).length || l.some((n) => !(n.rate > 0.4 && n.rate < 3)))
      fault('phrase', `${p} is odd`);
  }
  return `${told.join('; ')}; a comb of ${COMB.length} teeth, ${worst.toFixed(0)} cents off at most`;
}
