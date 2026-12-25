import { flags } from './flags.js';

// Three tiers plus an automatic governor. ?quality= pins a tier.
//
//   quality.s        settings in force. The same object for good: read it at the moment of use, or follow the `quality` event
//   quality.tier     'low' | 'medium' | 'high'       quality.step   how far the governor has stepped down, 0 .. STEPS
//   quality.set(t)   choose a tier                   quality.auto() back to the tier this device seems made for
//
// The governor judges frame times in windows of up to a second and steps down when most frames run long, in this
// order: flake count, shadow size, effects, resolution; two steps at once when frames take twice as long as they may.
// After a long good spell it tries one step up; if that proves too much it steps back and waits four times as long
// before the next try, so it settles instead of swinging. Where the whole ladder still leaves fewer than thirty frames a second, it goes
// on in the tier below. Where it came to rest is kept in the browser: the next visit on this device begins there, not with a stutter.
// A graphics chip known to be small begins lower, or with fewer pixels, so that it need not give up the depth of field.
export const TIERS = {
  high: {
    flakes: 49152,
    shadow: 2048,
    msaa: 4,
    dof: 2,
    bloom: true,
    reflect: 512,
    dpr: 2,
    lodBias: 1.4,
    shadowEvery: 1,
    grass: 1,
    triangles: 800e3,
  },
  medium: {
    flakes: 32768,
    shadow: 1536,
    msaa: 4,
    dof: 1,
    bloom: true,
    reflect: 384,
    dpr: 1.75,
    lodBias: 1,
    shadowEvery: 2,
    grass: 0.7,
    triangles: 440e3,
  },
  low: {
    flakes: 16384,
    shadow: 1024,
    msaa: 0,
    dof: 0,
    bloom: true,
    reflect: 256,
    dpr: 1.25,
    lodBias: 0.65,
    shadowEvery: 3,
    grass: 0.4,
    triangles: 335e3,
  },
};

// A canvas may be much larger than a phone's. More pixels than these would only be drawn to be thrown away by the eye, so a 5K screen
// gets a lower ratio instead of three times the work.
const PIXELS = { high: 4.6e6, medium: 3e6, low: 1.3e6 };

/** What each step takes away. Always applied to a fresh copy of the tier, so a step can be given back exactly. */
const LADDER = [
  (s) => {
    s.flakes = Math.max(12288, Math.round((s.flakes * 0.5) / 4096) * 4096);
  },
  (s) => {
    s.shadow = Math.min(s.shadow, 1024);
    s.shadowEvery = Math.max(2, s.shadowEvery);
    s.reflect = 256;
  },
  (s) => {
    s.dof = Math.min(s.dof, 1);
    s.msaa = Math.min(s.msaa, 2);
    s.lodBias *= 0.85;
  },
  (s) => {
    s.dof = 0;
    s.msaa = 0;
  },
  (s) => {
    s.scale = 0.84;
  },
  (s) => {
    s.scale = 0.68;
    s.flakes = 12288;
    s.shadowEvery = 3;
  },
];
export const STEPS = LADDER.length;
const BELOW = { high: 'medium', medium: 'low' };
export function settingsFor(tier, step = 0) {
  const s = { ...TIERS[tier], scale: 1 };
  for (let i = 0; i < Math.min(step, STEPS); i++) LADDER[i](s);
  return s;
}

// What the name of a graphics chip tells, where the browser gives it away: the tier to begin with, and how many pixels are enough. Only chips known
// to be small stand here. It is a first guess, and the governor has the last word.
const CHIPS = [
  [/Adreno \(TM\) (?:[2-5]\d\d|6[0-2]\d|7[01]\d)\b|Mali-(?:4|T|G[35]\d\b|G68\b|G7[1-6]\b)|PowerVR (?:Rogue|SGX|B)|VideoCore/i, 'low'],
  [/Intel.*HD Graphics/i, 'low'], // UHD as well
  [/Intel(?!.*\bArc)|Radeon(?:\(TM\))?(?: RX)?(?: Vega \d+| \d{3}M)? Graphics|GeForce (?:MX|GT |[6-9]\d\dM)/i, 'medium'],
  [/Apple M\d+\b(?! (?:Pro|Max|Ultra))|Radeon Pro|Snapdragon/i, 'high', 3.2e6],
  [/Apple GPU/, 'high', 3.6e6], // Safari does not say which
  [/swiftshader|llvmpipe|software|basic render/i, 'medium'], // no chip at all: a processor does the drawing
];
const RANK = ['low', 'medium', 'high'];

function guessTier() {
  const n = globalThis.navigator;
  if (!n) return 'medium';
  if (/iPhone|iPad/.test(n.userAgent)) return 'medium'; // iOS under-reports its cores
  const mobile = /Android|Mobile/i.test(n.userAgent) || (n.maxTouchPoints > 1 && globalThis.innerWidth < 900);
  const cores = n.hardwareConcurrency || 4;
  if (mobile) return cores >= 6 ? 'medium' : 'low';
  return cores >= 8 ? 'high' : 'medium';
}

const WINDOW = 48; //       most frames per verdict
const SECOND = 1000; //     ms after which a verdict is given on fewer, but on 20 at least
const SETTLE = 450; //      ms ignored after a change, while targets are rebuilt
const AWAY = 250; //        ms: longer than this and the tab was away, unless it happens again and again
const GOAL = 1000 / 60; //  sixty a second are enough, also on faster screens
const CLIMB = 24000; //     ms of nothing but good windows before a step up is tried
const PROVEN = 180000; //   ms a step up has to last before it counts as a success
const FLOOR = 1000 / 31; // ms: a typical frame longer than this at the foot of the ladder, and the tier itself is too much

export class Quality {
  constructor(bus, { tier = null, pinned = null } = {}) {
    this.bus = bus;
    this.pinned = pinned ?? !!flags.quality;
    this.tier = tier || flags.quality || guessTier();
    this.s = settingsFor(this.tier);
    this.chip = {}; //       what its name says about the graphics chip: { tier, pixels }
    this.step = 0;
    this.ms = 16.7;
    this.limit = STEPS; //   the last step the governor may take
    this.paused = false; //  set while the picture is deliberately slow (the woodblock print)
    this.resting = 0; //     > 0: the engine skips drawing for this many frames so we can hear the screen's own rhythm
    this.log = []; //        the last few decisions, for the debug overlay
    this.win = new Float32Array(WINDOW);
    this.sum = 0;
    this.time = 0;
    this.entered = false;
    this.seen = 0;
    this.reset();
    bus.on?.('entered', () => {
      this.entered = true;
      this.reset();
    });
  }
  reset() {
    this.settle();
    this.bad = 0;
    this.longs = 0;
    this.goodFor = 0;
    this.wait = CLIMB;
    this.climbed = -Infinity;
    this.before = 0;
    this.useless = 0; // steps down that changed nothing
    this.capped = 0; //                  the browser's own limit in ms per frame (battery saver), 0 for none
  }
  settle(ms = SETTLE) {
    this.n = 0;
    this.sum = 0;
    this.deaf = this.time + ms;
  }
  get scale() {
    return this.s.scale;
  }
  /** The pixel ratio to draw at, for a canvas of so many CSS pixels. */
  dprFor(area = (globalThis.innerWidth || 1) * (globalThis.innerHeight || 1)) {
    const most = Math.min(PIXELS[this.tier], (!this.pinned && this.chip.pixels) || Infinity);
    return Math.min(2, globalThis.devicePixelRatio || 1, this.s.dpr, Math.sqrt(most / Math.max(1, area))) * this.s.scale;
  }
  get dpr() {
    return this.dprFor();
  }
  /** The frame time to hold, in ms. */
  get goal() {
    return Math.max(GOAL, this.capped);
  }

  set(tier) {
    if (!TIERS[tier]) return;
    this.tier = tier;
    this.reset();
    this.apply(0, 'chosen');
  }
  /** The tier this device seems made for. */
  guess() {
    return flags.quality || RANK[Math.min(RANK.indexOf(guessTier()), RANK.indexOf(this.chip.tier ?? 'high'))];
  }
  /** What the graphics chip is called. Heard before anything is built, so a small one simply begins lower. */
  know(name) {
    const [, tier, pixels] = CHIPS.find(([chip]) => chip.test(name)) ?? [];
    this.chip = { tier, pixels };
    if (!this.pinned && RANK.indexOf(tier ?? 'high') < RANK.indexOf(this.tier)) this.begin(tier, 0, 'a small chip');
  }
  auto() {
    this.set(this.guess());
  }
  lower() {
    if (this.step < this.limit) this.apply(this.step + 1, 'slow');
  }
  /** The foot of the ladder and still too slow: on in the tier below. Not where a processor draws (limit): there frames are few whatever we give up. */
  sink() {
    if (!BELOW[this.tier] || this.limit < STEPS) return;
    this.tier = BELOW[this.tier];
    this.apply(STEPS, 'slow');
  }
  /** Begin lower than this device seemed made for. Before anything is built, so nobody needs to hear of it. */
  begin(tier, step, why) {
    this.tier = tier;
    this.step = Math.max(0, Math.min(STEPS, step));
    Object.assign(this.s, settingsFor(tier, this.step));
    this.log.push(`0 s: ${why}, ${tier}${this.step ? ` -${this.step}` : ''}`);
  }
  apply(step, why) {
    this.step = Math.max(0, Math.min(why === 'by hand' ? STEPS : this.limit, step));
    Object.assign(this.s, settingsFor(this.tier, this.step));
    this.settle();
    this.bad = 0;
    this.goodFor = 0;
    this.log.push(`${(this.time / 1000).toFixed(0)} s: ${why}, ${this.tier}${this.step ? ` -${this.step}` : ''}`);
    if (this.log.length > 5) this.log.shift();
    this.bus.emit('quality', { tier: this.tier, step: this.step, settings: this.s, why });
  }

  /** Feed the raw interval between two frames in ms, once per frame. */
  sample(ms) {
    if (!(ms > 0)) return;
    if (this.resting > 0) {
      this.rest(ms);
      return;
    }
    const judging = !this.pinned && !this.paused && !flags.still && (this.entered || ++this.seen > 1500); // while the world is being built every frame is long
    if (ms > AWAY) {
      // one gap: the tab was away. Five in a row: this device is drowning
      this.settle(Math.max(100, this.deaf - this.time));
      if (judging && ++this.longs >= 5) {
        this.longs = 0;
        if (this.step < this.limit) this.apply(this.step + 2, 'drowning');
        else this.sink();
      }
      return;
    }
    this.longs = 0;
    this.time += ms;
    this.ms += (ms - this.ms) * 0.06;
    if (!judging) return;
    if (this.time < this.deaf) return;
    this.win[this.n++] = ms;
    this.sum += ms;
    if (this.n === WINDOW || (this.sum >= SECOND && this.n >= 20)) {
      const { n, sum } = this;
      this.n = 0;
      this.sum = 0;
      this.judge(n, sum);
    }
  }

  /** One verdict per window. The typical frame counts, so a few long ones (a shader, a collection) change nothing. */
  judge(n, sum) {
    const a = this.win.subarray(0, n).sort(),
      typical = a[n >> 1],
      spread = a[(n * 7) >> 3] - a[n >> 3],
      long = this.goal * 1.3;
    let missed = 0;
    for (let i = 0; i < n; i++) if (a[i] > long) missed++;
    if (typical > this.goal * 1.18 || missed > n * 0.35) {
      this.goodFor = 0;
      if (++this.bad < (typical > 40 ? 1 : 2)) return;
      // Frames as regular as a clock that no step improves: perhaps the browser holds the rate down. Stop drawing for a moment and listen.
      if (this.before && Math.abs(typical - this.before) < typical * 0.04 && spread < typical * 0.15) this.useless++;
      else this.useless = 0;
      this.before = typical;
      if (this.useless === 2 && !this.capped) {
        this.resting = 8;
        this.beats = 0;
        this.beat = 0;
        return;
      }
      let by = typical > this.goal * 1.9 ? 2 : 1;
      // the last step up was too much
      if (this.time - this.climbed < PROVEN) {
        this.wait *= 4;
        this.climbed = -Infinity;
        by = 1;
      }
      if (this.step < this.limit) this.apply(this.step + by, 'slow');
      else if (typical > FLOOR && typical > this.goal * 1.18) this.sink();
      return;
    }
    this.bad = 0;
    this.before = 0;
    this.useless = 0;
    this.goodFor = missed <= n * 0.06 ? this.goodFor + sum : 0;
    // plugged in again
    if (this.capped && typical < this.capped * 0.7) {
      this.capped = 0;
      this.goodFor = 0;
    }
    if (this.step > 0 && this.goodFor > this.wait) {
      this.climbed = this.time;
      this.apply(this.step - 1, 'room to spare');
    }
  }

  /** Nothing is being drawn: the intervals now are the screen's own. */
  rest(ms) {
    // the first few still carry work in flight
    if (--this.resting < 4) {
      this.beat += ms;
      this.beats++;
    }
    if (this.resting > 0) return;
    const own = this.beat / this.beats;
    if (own > GOAL * 1.5) {
      // give back what was taken in vain
      this.capped = own;
      this.apply(this.step - 2, 'rate held by the browser');
    } else if (this.step < this.limit) this.apply(this.step + 1, 'slow');
  }
}

const KEY = 'dome:mem:rest'; // wiped with everything else this browser remembers (core/memory.js)

/** Keeps in `shelf()`, a browser's storage, where the governor came to rest, and begins there: one step higher, so that a single bad evening is soon
 *  forgotten. It says something about the device and nothing about the visitor. */
export function remember(quality, shelf) {
  if (quality.pinned || flags.still) return;
  const own = quality.tier;
  try {
    const last = JSON.parse(shelf().getItem(KEY));
    if (last && (last.tier === own || last.tier === BELOW[own] || last.tier === BELOW[BELOW[own]]) && last.step >= 0)
      quality.begin(last.tier, last.step - 1, 'as last time');
  } catch {
    /* nothing kept, or nothing may be kept */
  }
  quality.bus.on('quality', ({ tier, step, why }) => {
    if (why === 'by hand') return;
    try {
      if (why === 'chosen' || (tier === own && !step)) shelf().removeItem(KEY);
      else shelf().setItem(KEY, JSON.stringify({ tier, step }));
    } catch {
      /* then not */
    }
  });
}
