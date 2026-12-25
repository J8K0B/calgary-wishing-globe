import { TAU, hill, path } from './dsp.js';
import { crunch } from './weather.js';

// The winter of 1988: runners on ice, skis in a track.

export default {
  /** Four men and a sled go by. The runners roar on the ice and the walls of the run throw it back; nobody on board can hear anything else. */
  sled: {
    seconds: 3.4,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        by = path([0, 0], [0.42, 1], [0.52, 1], [1, 0]),
        near = (u) => 0.12 + 0.88 * by(u) ** 1.8,
        side = [-0.8, 0, 0.8];
      side.forEach((pan, i) => {
        const here = (u) => near(u) * Math.max(0, 1 - Math.abs(u - (0.2 + 0.3 * i)) * 2.6) * hill(u, 0.12, 0.3),
          tone = (u) => 1.12 - 0.24 * u; // coming it sounds higher than going
        T.hiss(0, 3.3, {
          type: 'lp',
          f: (u) => 190 * tone(u),
          q: 1.2,
          a: (u, t) => 1.1 * here(u) * (1 + 0.22 * Math.sin(TAU * 13 * t)),
          pan,
        });
        T.hiss(0, 3.3, { f: (u) => 860 * tone(u), q: 1.3, a: (u, t) => 0.5 * here(u) * (1 + 0.3 * Math.sin(TAU * 21 * t + 1)), pan });
        T.hiss(0, 3.3, { f: (u) => 3400 * tone(u), q: 0.8, a: (u) => 0.16 * here(u) ** 1.3, pan });
        T.reed(0, 3.3, {
          f: (u, t) => 214 * tone(u) * (1 + 0.02 * Math.sin(TAU * 5.3 * t)),
          a: (u) => 0.05 * here(u),
          g: 0.6,
          rough: 0.8,
          pan,
        });
      });
      T.scatter(
        0.2,
        3,
        (u) => 22 * by(u),
        (t) => T.modes(t, [[143, 0.05, 1], [388, 0.035, 0.7], [905, 0.02, 0.4]], 0.09 + 0.12 * r(), { soft: 0.0009, rate: r.range(0.8, 1.25), pan: (t - 1.6) * 0.5 }), // prettier-ignore
      );
      T.done({ fade: 0.5, rise: 0.03, low: 45 });
    },
  },
  /** It tips over, quite slowly, and goes on without asking anybody. Then it is very quiet, and somebody laughs: that is not in here. */
  'sled.tip': {
    seconds: 2.4,
    stereo: true,
    make(T) {
      const { r } = T,
        shell = [
          [117, 0.13, 1],
          [204, 0.12, 0.9],
          [361, 0.1, 0.7],
          [648, 0.07, 0.5],
          [1190, 0.04, 0.32],
        ];
      T.modes(0, shell, 1, { soft: 0.0011 });
      T.hiss(0, 0.05, { type: 'lp', f: 1600, a: (u) => 0.6 * (1 - u) ** 2 });
      T.modes(0.16, shell, 0.5, { soft: 0.0011, rate: 1.12, pan: 0.3 });
      for (const pan of [-1, 1]) {
        T.hiss(0.05, 1.9, {
          f: (u) => 1500 - 900 * u,
          q: 0.7,
          a: (u, t) => 0.36 * (1 - u) ** 1.5 * (0.7 + 0.3 * Math.sin(TAU * (19 - 9 * u) * t + pan)),
          pan,
        });
        T.hiss(0.05, 1.7, { f: (u) => 4200 - 1900 * u, q: 0.7, a: (u) => 0.13 * (1 - u) ** 1.7, pan });
      }
      let t = 0.3;
      for (let i = 0; i < 6; i++) {
        T.modes(t, shell, 0.24 * r.range(0.5, 1) * (1 - i / 7), { soft: 0.0012, rate: r.range(0.9, 1.3), pan: r.range(-0.4, 0.4) });
        t += r.range(0.12, 0.26);
      }
      crunch(T, 1.75, 0.34, 0.12, { body: 0.6 }); // and slides into the soft snow
      T.done({ fade: 0.5, low: 45 });
    },
  },
  /** Down the in-run: two grooves of ice, faster and faster, the air begins to sing, and then there is nothing under the skis any more. */
  ski: {
    seconds: 2.5,
    stereo: true,
    make(T) {
      const { r } = T,
        L = 1.7,
        v = (u) => u ** 0.75;
      for (const pan of [-1, 1]) {
        T.hiss(0, L, {
          f: (u) => 1100 + 3300 * v(u),
          q: 0.8,
          a: (u, t) => (0.05 + 0.4 * v(u)) * Math.min(1, u * 8) * Math.min(1, (1 - u) * 40) * (1 + 0.14 * Math.sin(TAU * 17 * t + pan)),
          pan,
        });
        T.hiss(0, L, { type: 'lp', f: (u) => 150 + 260 * v(u), q: 1, a: (u) => 0.55 * v(u) * Math.min(1, (1 - u) * 40), pan });
        // in the air
        T.hiss(0.3, 2.1, { f: (u) => 420 + 700 * hill(u, 0.62), q: 1.1, a: (u) => 0.17 * hill(u, 0.66, 0.3), pan });
      }
      for (let t = 0.2; t < L; t += 0.21 / (0.5 + 1.4 * (t / L))) T.modes(t, [[210, 0.03, 0.5], [530, 0.02, 0.4]], 0.16, { soft: 0.0008, pan: r.range(-0.4, 0.4) }); // prettier-ignore
      T.modes(L, [[176, 0.05, 1], [402, 0.035, 0.7], [950, 0.02, 0.4]], 0.42, { soft: 0.0006 }); // prettier-ignore
      T.done({ fade: 0.6, rise: 0.02, low: 60 });
    },
  },
  /** Down again: the tails first, then all of it, and a long soft plough. */
  'ski.land': {
    seconds: 1.5,
    stereo: true,
    make(T) {
      const { r } = T,
        flat = [
          [131, 0.07, 1],
          [262, 0.055, 0.9],
          [540, 0.035, 0.7],
          [1120, 0.02, 0.45],
        ];
      T.modes(0, flat, 0.7, { soft: 0.0008, pan: -0.25, rate: r.range(0.97, 1.03) });
      T.modes(0.045, flat, 1, { soft: 0.0008, pan: 0.25, rate: 0.93 });
      crunch(T, 0.05, 0.3, 0.8, { body: 1 });
      for (const pan of [-1, 1]) {
        T.hiss(0.05, 1.25, { f: (u) => 2700 - 1500 * u, q: 0.6, a: (u) => 0.34 * Math.min(1, u * 16) * (1 - u) ** 1.7, pan });
        T.hiss(0.05, 0.6, { type: 'lp', f: 300, a: (u) => 0.4 * (1 - u) ** 2, pan });
      }
      T.scatter(
        0.1,
        1.2,
        (u) => 500 * (1 - u),
        (t) => T.ring(t, 1400 * 4 ** r(), 0.004, 0.06 * r() ** 2, { ph: r() * TAU, pan: r.range(-0.8, 0.8) }),
      );
      T.done({ fade: 0.4, low: 45 });
    },
  },
};
