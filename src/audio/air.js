import { clamp, lerp, noise3, smoothstep } from '../core/random.js';
import { dB } from './place.js';

const LOW = dB(-19),
  PINES = dB(-22),
  EDGE = dB(-17),
  HUSH = dB(-23);

// The night itself: wind and falling snow, made out of four long stretches of noise that run beside each other at unequal speeds, and shaped from moment to
// moment. What moves it is the same wind that moves the branches, so what is heard is what is seen. And far away, rarely, something calls.
//   low      the body of the wind, 150 to 500 Hz          pines   matsukaze (松風), wind in pine needles, the sound of a kettle in a tea room
//   edge     a ridge or an eave that begins to whistle    hush    flakes that touch
export class Air {
  constructor(voices, larder) {
    this.voices = voices;
    this.larder = larder;
    this.n = null;
    this.t = Math.random() * 1000;
    this.now = 0;
    this.cast = this.greeted = false;
    this.wait = { bell: 8 + 6 * Math.random(), ice: 45 + 60 * Math.random(), owl: 150 + 200 * Math.random() }; // whoever has just come in hears the bell once, by day too
  }
  start() {
    const {
        voices: { ac, mixer },
        larder,
      } = this,
      got = ['~air.1', '~air.2', '~hush.1', '~hush.2'].map((n) => larder.take(n));
    if (got.some((b) => !b)) return false;
    const out = ac.createGain();
    out.gain.value = 1;
    out.connect(mixer.globe.soft);
    const air = ac.createGain();
    air.gain.value = 0.16;
    air.connect(mixer.snow);
    out.connect(air);
    const all = [out, air],
      src = (b, rate) => {
        const s = ac.createBufferSource();
        s.buffer = b;
        s.loop = true;
        s.playbackRate.value = rate;
        s.start(0, Math.random() * b.duration);
        all.push(s);
        return s;
      };
    const way = (from, type, f, q) => {
      const b = ac.createBiquadFilter(),
        g = ac.createGain(),
        p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
      if (type) {
        b.type = type;
        b.frequency.value = f;
        b.Q.value = q;
      } else b.type = 'allpass';
      g.gain.value = 0;
      from.connect(b);
      b.connect(g);
      g.connect(p);
      p.connect(out);
      all.push(b, g, p);
      return { f: b.frequency, q: b.Q, g: g.gain, p: p.pan || null };
    };
    const a = src(got[0], 0.93),
      b = src(got[1], 1.06);
    this.n = {
      all,
      out: out.gain,
      low: way(a, 'bandpass', 220, 0.75),
      pines: way(b, 'bandpass', 1300, 0.55),
      edge: way(b, 'bandpass', 540, 15),
      h1: way(src(got[2], 0.94), null),
      h2: way(src(got[3], 1.07), null),
    };
    if (this.n.h1.p) {
      this.n.h1.p.value = -0.55;
      this.n.h2.p.value = 0.55;
    }
    return true;
  }
  to(p, v) {
    if (Number.isFinite(v)) p.setTargetAtTime(v, this.now, 0.22);
  }
  /** w: { wind, side, falling, stir, night, quiet, toMidnight (hours), out, river, owl }, all plain numbers */
  update(now, dt, w, stage) {
    if (!this.n && !this.start()) return;
    const { n } = this;
    this.t += dt;
    this.now = now;
    const t = this.t;
    const live = noise3(t * 0.23, 1.7, 0) * 0.6 + noise3(t * 0.71, 9.1, 0) * 0.4,
      s = clamp(w.wind * lerp(0.55, 1.45, live), 0, 2.4),
      hard = Math.min(1.2, s); // no gust like the last one
    this.to(n.out, lerp(1, 0.7, w.out)); // the ball hums along; without this the wind would be louder at the desk than in the snow
    this.to(n.low.f, 150 + 270 * hard * lerp(0.8, 1.2, noise3(t * 0.5, 4.4, 2)));
    this.to(n.low.g, LOW * (1.4 + 1.9 * s ** 1.1));
    this.to(n.pines.f, 950 + 1050 * hard);
    this.to(n.pines.g, PINES * (0.1 + 1.6 * s ** 1.45));
    this.to(n.edge.f, 430 + 330 * hard * lerp(0.75, 1.25, noise3(t * 0.9, 0, 5.5)));
    this.to(n.edge.g, EDGE * smoothstep(0.55, 1.6, s) * (0.4 + 0.6 * noise3(t * 1.3, 2, 8)));
    const flakes = (0.35 + 0.65 * w.falling) * (1 + 0.6 * w.wind) + 2.6 * w.stir;
    this.to(n.h1.g, HUSH * flakes * lerp(0.8, 1.2, noise3(t * 0.31, 6, 1)));
    this.to(n.h2.g, 0.9 * HUSH * flakes * lerp(0.8, 1.2, noise3(t * 0.27, 3, 6)));
    if (n.low.p) {
      this.to(n.low.p, 0.3 * w.side);
      this.to(n.pines.p, 0.42 * w.side + 0.2 * (live - 0.5));
      this.to(n.edge.p, clamp(0.6 * w.side + 0.5 * (noise3(t * 0.17, 8, 8) - 0.5), -0.8, 0.8));
    }

    // ---- far away
    const { wait } = this;
    if (w.quiet) return;
    // it takes a fifth of a second to cast
    if (wait.bell < 6 && !this.cast) {
      this.cast = true;
      stage.prepare('bell.temple');
    }
    // a valley further on; in the last hours of the year the bell has another task
    if ((w.night > 0.4 || !this.greeted) && (wait.bell -= dt) < 0 && !(w.toMidnight > -0.1 && w.toMidnight < 3.2)) {
      wait.bell = 240 + 300 * Math.random();
      this.cast = false;
      this.greeted = true;
      stage.play('bell.temple', { at: [-6, -1, -15], side: 'globe', gain: 0.22, rate: 0.94, top: 800, tail: 2, caption: '' });
    }
    if (w.river && (wait.ice -= dt) < 0) {
      wait.ice = 110 + 190 * Math.random();
      const a = Math.random() * 6.283,
        q = Math.sqrt(Math.random()) * 0.8,
        x = w.river.x + Math.cos(a) * w.river.rx * q,
        z = w.river.z + Math.sin(a) * w.river.rz * q;
      stage.play('ice.sing', { at: [x, w.river.y, z], gain: 0.55, rate: 0.85 + 0.3 * Math.random(), caption: '' });
      w.sing?.(x, z);
    }
    if (w.owl && w.night > 0.6 && (wait.owl -= dt) < 0) {
      wait.owl = 260 + 340 * Math.random();
      stage.play('owl.hoot', { at: w.owl, gain: 0.45, caption: '' });
    }
  }
  dispose() {
    if (this.n)
      for (const x of this.n.all)
        try {
          x.stop?.();
          x.disconnect();
        } catch {
          /* loose already */
        }
    this.n = null;
  }
}
