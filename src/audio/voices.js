import { TABLE, LOOPS, NOW_AND_THEN } from './table.js';
import { ear, place, sideOf, underRoof, within, dB } from './place.js';

// Everything that sounds. Twenty-four strips (level, air, direction, two echoes) are made once and used in turn; the only thing made for a new
// sound is its source. When all are taken, the one that has grown quietest gives way.
export const MAX = 24;
const SPARE = 4,
  FADE = 0.012,
  here = { level: 1, cut: 20000, pan: 0, far: 0 };
const turn = (p, x, now, tau) => {
  if (tau) p.setTargetAtTime(x, now, tau);
  else {
    p.cancelScheduledValues(now);
    p.setValueAtTime(x, now);
  }
};
const near = (a, b) => Math.abs(a - b) <= 0.012 * Math.abs(b) + 1e-6;
/** What was made at a quarter of the rate has nothing up there but the mirror images of its low notes. */
const topOf = (buffer, ac, rate) => (buffer.sampleRate < ac.sampleRate * 0.4 ? buffer.sampleRate * 0.36 * Math.min(1, rate) : 0);

class Strip {
  constructor(mixer) {
    const { ac } = mixer;
    this.level = ac.createGain();
    this.low = ac.createBiquadFilter();
    this.low.type = 'lowpass';
    this.low.Q.value = -3;
    this.pan = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
    this.air = ac.createGain();
    this.tail = ac.createGain();
    this.level.connect(this.low);
    this.low.connect(this.pan);
    this.pan.connect(this.air);
    this.pan.connect(this.tail);
    this.tail.connect(mixer.valley);
    this.bus = null;
    this.airTo = null;
    this.free = true;
  }
  to(bus, air) {
    if (this.bus === bus && this.airTo === air) return;
    if (this.bus) {
      this.pan.disconnect(this.bus);
      this.air.disconnect(this.airTo);
    }
    this.pan.connect(bus);
    this.air.connect(air);
    this.bus = bus;
    this.airTo = air;
  }
}

export class Voices {
  constructor(mixer) {
    this.mixer = mixer;
    this.ac = mixer.ac;
    this.strips = Array.from({ length: MAX + SPARE }, () => new Strip(mixer));
    this.live = [];
    this.leaving = [];
    this.played = 0;
    this.stolen = 0;
  }

  /** Loudness of a voice at this moment, roughly: what it started with, less what it has lost since. */
  loud(v, now) {
    return v.held ? 1e9 : v.now * 10 ** (-2.2 * Math.max(0, (now - v.from) / v.long));
  }

  /** Find a strip. held: loops and the music box, which nothing may take away. */
  open(name, { at = null, gain = 1, side, held = false, long = 1 }) {
    const row = TABLE[name][2],
      now = this.ac.currentTime;
    side ??= at ? sideOf(at) : row.place || 'near';
    const hall = side === 'room' ? 0 : at ? +(underRoof(at[0], at[1], at[2]) > 0.3) : ear.hall;
    place(here, at, row.carry, row.through ? ear.hall : hall);
    const base = dB(TABLE[name][0] + 20),
      level = base * gain * here.level;
    if (!held) {
      let same = 0,
        first = null;
      for (const v of this.live)
        if (v.name === name && !v.held) {
          same++;
          first ??= v;
        }
      if (same >= (row.crowd || 4)) {
        if (this.loud(first, now) > level * 1.5) return null;
        this.drop(first);
      }
      if (this.live.length >= MAX) {
        let low = null,
          q = level * 1.2;
        for (const v of this.live) {
          const l = this.loud(v, now);
          if (l < q) {
            q = l;
            low = v;
          }
        }
        if (!low) return null;
        this.drop(low);
        this.stolen++;
      }
    }
    this.sweep(now);
    const s = this.strips.find((x) => x.free);
    if (!s) return null;
    s.free = false;
    const { mixer } = this,
      bus = mixer[side],
      v = {
        name,
        row,
        at: at ? [at[0], at[1], at[2]] : null,
        base,
        gain,
        side,
        hall,
        held,
        strip: s,
        sources: [],
        from: now,
        long,
        now: level,
        level: 0,
        cut: 0,
        pan: 0,
        wet: 0,
        deep: 1,
        leave: Infinity,
        gone: false,
      };
    // what the visitor holds sounds in the room where he is
    const outside = side === 'room' || (side === 'near' && ear.out > 0.5);
    s.to(row.duck ? bus.hard : bus.soft, outside ? mixer.study : hall > 0.3 ? mixer.hall : mixer.snow);
    this.live.push(v);
    this.aim(v, now, 0);
    return v;
  }
  /** Bring a voice to where it is heard from now. tau 0: at once. */
  aim(v, now, tau = 0.06) {
    const { strip: s, row } = v;
    place(here, v.at, row.carry, row.through ? ear.hall : v.hall);
    const level = v.base * v.gain * here.level,
      cut = v.top ? Math.min(v.top, here.cut) : here.cut,
      wet = v.hall ? Math.max(0.14, row.air || 0) * (0.6 + 1.5 * here.far) : (row.air || 0) * (0.45 + 0.75 * here.far); // a hall answers everywhere alike
    if (!tau || !near(level, v.level)) {
      v.level = level;
      turn(s.level.gain, level, now, tau);
      if (v.held) v.now = level;
    }
    if (!tau || !near(cut, v.cut)) {
      v.cut = cut;
      turn(s.low.frequency, cut, now, tau);
    }
    if (s.pan.pan && (!tau || Math.abs(here.pan - v.pan) > 0.01)) {
      v.pan = here.pan;
      turn(s.pan.pan, here.pan, now, tau);
    }
    if (!tau || !near(wet, v.wet)) {
      v.wet = wet;
      turn(s.air.gain, wet, now, tau);
      turn(s.tail.gain, v.side === 'near' ? 0 : (row.tail || 0) * (0.5 + 0.8 * here.far) * v.deep, now, tau);
    }
  }
  /** Play one take. Returns the voice, or null when it would not have been heard. */
  play(name, buffer, { at, gain = 1, rate = 1, delay = 0, side } = {}) {
    const { ac } = this,
      long = buffer.duration / rate,
      v = this.open(name, { at, gain, side, long });
    if (!v) return null;
    v.from = ac.currentTime + delay;
    v.top = topOf(buffer, ac, rate);
    if (v.top) this.aim(v, ac.currentTime, 0);
    this.feed(v, buffer, { rate, at: v.from }).onended = () => this.close(v);
    this.played++;
    return v;
  }
  /** Put a source on a strip. */
  feed(v, buffer, { rate = 1, at = 0, level = 1, loop = false, filter = null, offset = 0 } = {}) {
    const { ac } = this,
      src = ac.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.loop = loop;
    let head = src;
    if (filter) {
      const f = ac.createBiquadFilter();
      f.type = filter[0];
      f.frequency.value = filter[1];
      f.Q.value = filter[2];
      head.connect(f);
      head = f;
    }
    if (level !== 1) {
      const g = ac.createGain();
      g.gain.value = level;
      head.connect(g);
      head = g;
    }
    head.connect(v.strip.level);
    src.start(Math.max(at, ac.currentTime), offset);
    v.sources.push(src);
    src.last = head;
    return src;
  }
  /** A loop starts, or a stretch of one. layers: [[buffer, share, speed, filter]] */
  run(name, layers, o = {}) {
    const v = this.open(name, { ...o, held: true });
    if (!v) return null;
    const now = this.ac.currentTime,
      g = v.strip.level.gain,
      up = o.rise ?? 0.5;
    g.cancelScheduledValues(now);
    g.setValueAtTime(0, now);
    g.setTargetAtTime(v.level, now, up / 3);
    v.rate = o.rate || 1;
    for (const [buffer, share, speed, filter] of layers) {
      const top = topOf(buffer, this.ac, speed),
        src = this.feed(v, buffer, {
          rate: speed * v.rate,
          level: share,
          loop: true,
          filter: filter || (top ? ['lowpass', top, -3] : null),
          offset: Math.random() * buffer.duration,
        });
      src.speed = speed;
    }
    return v;
  }
  /** A loop runs faster or slower. */
  pace(v, rate, now) {
    if (near(rate, v.rate)) return;
    v.rate = rate;
    for (const s of v.sources) if (s.speed) s.playbackRate.setTargetAtTime(s.speed * rate, now, 0.12);
  }
  /** Something short on a strip that goes on: a snap in the fire. */
  dot(v, buffer, o) {
    const src = this.feed(v, buffer, o);
    src.onended = () => {
      const i = v.sources.indexOf(src);
      if (i > 0) v.sources.splice(i, 1);
      src.last.disconnect();
      src.disconnect();
    };
  }
  /** The buffers that are sounding now. */
  playing() {
    return new Set(this.live.flatMap((v) => v.sources.map((s) => s.buffer)));
  }
  /** Fade out and give the strip back. */
  drop(v, seconds = 0.04) {
    if (v.gone) return;
    v.gone = true;
    const now = this.ac.currentTime,
      g = v.strip.level.gain,
      i = this.live.indexOf(v);
    if (i >= 0) this.live.splice(i, 1);
    g.cancelScheduledValues(now);
    g.setTargetAtTime(0, now, Math.max(FADE, seconds / 4));
    for (const s of v.sources) {
      s.onended = null;
      try {
        s.stop(now + seconds + 0.03);
      } catch {
        /* never started */
      }
    }
    v.until = now + seconds + 0.06;
    this.leaving.push(v);
  }
  /** Strips whose sound has faded out are free again. */
  sweep(now) {
    for (let i = this.leaving.length - 1; i >= 0; i--) if (now >= this.leaving[i].until) this.empty(this.leaving.splice(i, 1)[0]);
  }
  close(v) {
    if (v.gone) return;
    v.gone = true;
    const i = this.live.indexOf(v);
    if (i >= 0) this.live.splice(i, 1);
    this.empty(v);
  }
  empty(v) {
    for (const s of v.sources) {
      s.onended = null;
      try {
        s.last.disconnect();
        s.disconnect();
      } catch {
        /* loose already */
      }
    }
    v.sources.length = 0;
    v.strip.free = true;
  }
  /** A few times a second: the camera has moved. */
  update(now) {
    this.sweep(now);
    for (let i = this.live.length - 1; i >= 0; i--) {
      const v = this.live[i];
      if (now >= v.leave) this.drop(v, 0.9);
      else if (v.at || v.held) this.aim(v, now);
    }
  }
}

/** A loop as its owner sees it. It exists before there is any sound, and only takes a strip while it can be heard. */
export class Loop {
  constructor(name, { at = null, gain = 1, rate = 1 } = {}) {
    this.name = name;
    this.at = at ? [at[0], at[1], at[2]] : null;
    this.gain = within(gain, 0, 4, 0);
    this.rate = within(rate, 0.25, 4, 1);
    this.voice = null;
    this.stopped = false;
    this.next = 0;
  }
  set({ at, gain, rate } = {}) {
    if (at) {
      const o = at.x === undefined,
        x = o ? at[0] : at.x,
        y = o ? at[1] : at.y,
        z = o ? at[2] : at.z;
      if (Number.isFinite(x + y + z)) {
        const a = (this.at ??= [0, 0, 0]);
        a[0] = x;
        a[1] = y;
        a[2] = z;
      }
    }
    this.gain = within(gain, 0, 4, this.gain);
    this.rate = within(rate, 0.25, 4, this.rate);
  }
  stop(seconds) {
    this.stopped = true;
    if (this.voice) {
      this.owner.drop(this.voice, within(seconds, 0, 30, 0.5));
      this.voice = null;
    }
  }
  update(voices, larder, now) {
    this.owner = voices;
    const row = TABLE[this.name];
    place(here, this.at, row[2].carry);
    const level = dB(row[0] + 20) * this.gain * here.level,
      v = this.voice;
    if (v?.gone) this.voice = null;
    else if (v) {
      if (level < 4e-4) {
        voices.drop(v, 0.5);
        this.voice = null;
      } else {
        v.gain = this.gain;
        voices.pace(v, this.rate, now);
        if (this.at) (v.at ??= [0, 0, 0]).splice(0, 3, this.at[0], this.at[1], this.at[2]);
        this.sometimes(voices, larder, now, v);
      }
      return;
    }
    if (level < 8e-4) return;
    const parts = LOOPS[this.name],
      got = parts.map(([n]) => larder.take(n, now, false));
    if (got.some((b) => !b)) return; // on its way, after what somebody waits for
    this.voice = voices.run(
      this.name,
      parts.map(([, share, speed, filter], i) => [got[i], share, speed, filter]),
      { at: this.at, gain: this.gain, rate: this.rate },
    );
  }
  sometimes(voices, larder, now, v) {
    const more = NOW_AND_THEN[this.name];
    if (!more || now < this.next) return;
    const [names, every, share] = more,
      first = !this.next,
      take = larder.take(names[Math.floor(Math.random() * names.length)], now);
    this.next = now + 0.15 - Math.log(1 - Math.random()) * every;
    if (take && !first) voices.dot(v, take, { rate: 0.7 + 0.7 * Math.random(), level: share * (0.12 + 0.88 * Math.random() ** 2.5) });
  }
}
