import { clamp, lerp, noise3, smoothstep } from '../core/random.js';
import { ANCHORS, BOW, ELBOW, WATER } from '../core/layout.js';
import { dB, ear } from './place.js';
import { Loop } from './voices.js';

const LOW = dB(-19),
  PINES = dB(-22),
  EDGE = dB(-17),
  HUSH = dB(-23);

// What is there before anybody touches anything. Wind and falling snow, made out of four long stretches of noise that run beside each other at unequal speeds,
// and shaped from moment to moment; what moves them is the same wind that moves the branches, so what is heard is what is seen. The river, the city and the
// skaters, each at its place. And far away, rarely, something calls.
//   low      the body of the wind, 150 to 500 Hz          pines   wind in spruce needles
//   edge     a cable or an eave that begins to whistle    hush    flakes that touch
const { downtown, plaza88 } = ANCHORS,
  between = (a, b) => a + (b - a) * Math.random();

/** The nearest point of the open water: a river is heard where one stands beside it, not where its middle is. */
function bank(x, z, out) {
  let best = Infinity;
  for (const line of [BOW, ELBOW])
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1],
        [bx, bz] = line[i],
        dx = bx - ax,
        dz = bz - az,
        f = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
        px = ax + f * dx,
        pz = az + f * dz,
        d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < best && Math.hypot(px, pz) < 9.2) {
        best = d;
        out[0] = px;
        out[2] = pz;
      }
    }
  return out;
}

export class Air {
  constructor(voices, larder) {
    this.voices = voices;
    this.larder = larder;
    this.n = null;
    this.t = Math.random() * 1000;
    this.now = 0;
    this.cast = this.greeted = false;
    this.wait = { train: between(9, 15), pack: between(50, 130), ice: between(45, 105), owl: between(150, 350) }; // whoever has just come in hears the train once, by day too
    this.shore = [0, WATER, 6];
    this.river = new Loop('river', { at: this.shore, gain: 0 });
    this.city = new Loop('city', { at: [downtown.x, -1.4, downtown.z], gain: 0 });
    this.rink = new Loop('rink', { at: [plaza88.x, -3, plaza88.z], gain: 0 });
    this.warm = new Loop('chinook', { gain: 0 });
    this.places = [this.river, this.city, this.rink, this.warm];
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
  /** w: { wind, side, falling, stir, warm, night, quiet, toMidnight (hours), out, river, owl }, all plain numbers. Works at any hour, whatever is missing. */
  update(now, dt, w, stage) {
    this.now = now;
    this.around(now, dt, w, stage);
    if (!this.n && !this.start()) return;
    const { n } = this,
      { hall } = ear,
      warm = clamp(w.warm || 0),
      high = clamp((ear.y + 2.2) / 5) * (1 - w.out); // on the Tower and in the balloon there is more of it
    this.t += dt;
    const t = this.t;
    const live = noise3(t * 0.23, 1.7, 0) * 0.6 + noise3(t * 0.71, 9.1, 0) * 0.4,
      s = clamp(w.wind * lerp(0.55, 1.45, live) * (1 + 0.35 * high), 0, 2.4),
      hard = Math.min(1.2, s), // no gust like the last one
      cold = 1 - 0.6 * warm; // the dry whistle of the frost gives way when the wind turns warm
    this.to(n.out, lerp(1, 0.7, w.out) * (1 - 0.72 * hall)); // the ball hums along; without this the wind would be louder at the desk than in the snow. A roof keeps it out
    this.to(n.low.f, 150 + 270 * hard * lerp(0.8, 1.2, noise3(t * 0.5, 4.4, 2)));
    this.to(n.low.g, LOW * (1.4 + 1.9 * s ** 1.1));
    this.to(n.pines.f, (950 + 1050 * hard) * (1 - 0.5 * hall));
    this.to(n.pines.g, PINES * cold * (0.1 + 1.6 * s ** 1.45));
    this.to(n.edge.f, 430 + 330 * hard * lerp(0.75, 1.25, noise3(t * 0.9, 0, 5.5)));
    this.to(n.edge.g, EDGE * cold * smoothstep(0.55, 1.6, s) * (0.4 + 0.6 * noise3(t * 1.3, 2, 8)));
    const flakes = ((0.35 + 0.65 * w.falling) * (1 + 0.6 * w.wind) + 2.6 * w.stir) * (1 - 0.9 * hall);
    this.to(n.h1.g, HUSH * flakes * lerp(0.8, 1.2, noise3(t * 0.31, 6, 1)));
    this.to(n.h2.g, 0.9 * HUSH * flakes * lerp(0.8, 1.2, noise3(t * 0.27, 3, 6)));
    if (n.low.p) {
      this.to(n.low.p, 0.3 * w.side);
      this.to(n.pines.p, 0.42 * w.side + 0.2 * (live - 0.5));
      this.to(n.edge.p, clamp(0.6 * w.side + 0.5 * (noise3(t * 0.17, 8, 8) - 0.5), -0.8, 0.8));
    }
    if (!w.quiet) this.far(dt, w, stage);
  }

  /** What has its place: the river in front, the city behind the Dome, three on skates on the right. */
  around(now, dt, w, stage) {
    const { shore, river, city, rink } = this,
      night = clamp(w.night || 0),
      warm = clamp(w.warm || 0),
      soft = 1 - 0.35 * clamp(w.falling || 0), // falling snow takes the edge off everything
      k = 1 - Math.exp(-3 * dt),
      to = bank(ear.x, ear.z, (this.aim ??= [0, WATER, 6]));
    shore[0] += (to[0] - shore[0]) * k;
    shore[2] += (to[2] - shore[2]) * k;
    river.set({ at: shore, gain: (0.4 + 0.3 * warm) * soft });
    city.set({ gain: lerp(0.8, 0.5, night) * soft });
    rink.set({ gain: lerp(0.24, 0.17, night) * soft });
    // the chinook has a sound of its own while it is being shown (sky/chinook.system.js); on a day that is warm all day it is here
    const shown = stage.loops?.some((l) => l.name === 'chinook');
    this.warm.set({ gain: shown ? 0 : 0.55 * smoothstep(0.05, 0.7, warm) * (1 - 0.6 * ear.hall) });
    for (const l of this.places) l.update(this.voices, this.larder, now);
  }

  /** Far away, never twice after the same time. */
  far(dt, w, stage) {
    const { wait } = this,
      dark = w.night > 0.55,
      soft = 1 - 0.4 * clamp(w.falling || 0),
      stroke = w.toMidnight > -0.05 && w.toMidnight < 0.12; // the last minutes of the year belong to somebody else
    // it takes a while to make
    if (wait.train < 7 && !this.cast) {
      this.cast = true;
      stage.prepare('train.far');
    }
    if ((dark || !this.greeted) && (wait.train -= dt) < 0 && !stroke) {
      wait.train = between(280, 560);
      this.cast = false;
      this.greeted = true;
      stage.play('train.far', {
        at: [-9, -1, -14],
        side: 'globe',
        gain: 0.28 * soft,
        rate: between(0.94, 1.02),
        top: 1000,
        tail: 1,
        caption: '',
      });
    }
    // one of them begins, another one answers from the other side of the valley, and then they all have something to say
    if (dark && (wait.pack -= dt) < 0 && !stroke) {
      wait.pack = between(240, 520);
      const left = Math.random() < 0.5 ? -1 : 1,
        one = [7.6 * left, -1.4, -5.2],
        two = [-8.4 * left, -1.6, between(-4.5, -1)],
        late = between(2.6, 3.8);
      stage.play('coyote.howl', { at: one, gain: 0.3 * soft, rate: between(0.92, 1), top: 2600, tail: 1.5, caption: '' });
      stage.play('coyote.howl', { at: two, gain: 0.22 * soft, rate: between(1.05, 1.16), delay: late, top: 2400, tail: 1.5, caption: '' });
      for (let i = 0, t = late + between(2.4, 3.2); i < 4; i++, t += between(0.22, 0.6))
        stage.play('coyote.yip', {
          at: i % 2 ? one : two,
          gain: between(0.1, 0.2) * soft,
          rate: between(0.95, 1.25),
          delay: t,
          top: 2600,
          caption: '',
        });
    }
    if (w.river && (wait.ice -= dt) < 0) {
      wait.ice = between(110, 300);
      const a = Math.random() * 6.283,
        q = Math.sqrt(Math.random()) * 0.8,
        x = w.river.x + Math.cos(a) * w.river.rx * q,
        z = w.river.z + Math.sin(a) * w.river.rz * q;
      if ((w.warm || 0) < 0.3) stage.play('ice.sing', { at: [x, w.river.y, z], gain: 0.55, rate: between(0.85, 1.15), caption: '' });
      w.sing?.(x, z);
    }
    if (w.owl && dark && (wait.owl -= dt) < 0) {
      wait.owl = between(260, 600);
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
