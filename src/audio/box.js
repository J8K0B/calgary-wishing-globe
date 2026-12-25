import { SONGS, PHRASES, TEETH, FILED, notesOf, toothFor } from './tune.js';

// The music box plays. Notes are handed to the audio clock a little over a second ahead, so a busy picture cannot make it stumble; the whole
// box is one voice with many sources. Winding the key while it plays sends it back four bars, and the spring is fresh again.
const AHEAD = 1.3,
  PIN = 0.022; // seconds in a tooth's recording before the pin lets go
const HANDS = { right: 0.86, left: 0.5, high: 0.4 };
// every pin sits a little wrong, always in the same way
const teeth = TEETH.map((t) => t.id),
  worn = (n, i) => {
    const q = Math.sin(i * 78.233 + n.midi) * 43758.5453;
    return q - Math.floor(q) - 0.5;
  };

export class Box {
  constructor(voices, larder) {
    this.voices = voices;
    this.larder = larder;
    this.runs = [];
  }
  prepare() {
    this.larder.prepare([...teeth, '~works']);
  }
  /** A whole song with its spring and wheels ('musicbox.tune', 'musicbox.auld'), or a phrase (see PHRASES in tune.js) from a distance, without them:
   *  the melody alone, or with hands: 'both' as it is on the comb. */
  async play(name, { at = null, gain = 1, rate = 1, phrase = null, hands, delay = 0, side } = {}) {
    const { voices, larder } = this,
      spring = !phrase,
      song = SONGS[name] || SONGS['musicbox.tune'];
    const same = this.runs.filter((r) => r.spring === spring);
    if (same.length > (spring ? 0 : 2)) this.stop(same[0], 0.3); // one song, and at most three echoes of it
    const run = {
      spring,
      song,
      rate,
      notes: spring ? song.notes : notesOf(PHRASES[phrase] ? phrase : 'motto', hands ?? (phrase === 'motto' ? 'both' : 'right')),
      i: 0,
      from: 0,
      last: new Map(),
      voice: null,
      t0: 0,
      jump: null,
      works: null,
      over: false,
    };
    if (!spring) run.from = run.notes[0].eighth;
    this.runs.push(run);
    await Promise.all([...teeth, ...(spring ? ['~works'] : [])].map((n) => larder.fetch(n, voices.ac.currentTime)));
    if (run.over || !larder.shelves.size) return null;
    run.voice = voices.open(name, { at, gain, side, held: true });
    if (!run.voice) {
      this.stop(run);
      return null;
    }
    run.t0 = voices.ac.currentTime + Math.max(delay, spring ? 0.35 : 0.05);
    const hum = spring && larder.take('~works', 0);
    if (hum) {
      run.works = voices.feed(run.voice, hum, { level: 0.055, loop: true, offset: Math.random() });
      run.works.playbackRate.setValueAtTime(1.04, voices.ac.currentTime);
    }
    this.update(voices.ac.currentTime);
    return run;
  }
  time(run, e) {
    return run.t0 + (run.spring ? run.song.when(e) : (e - run.from) * run.song.pace) / run.rate;
  }
  /** The key is turned again. */
  rewind(now) {
    const r = this.runs.find((x) => x.spring && x.voice);
    if (!r) return;
    const { bars } = r.song;
    let bar = r.jump ? r.jump.bar : 0;
    while (bar < bars.length && this.time(r, bars[bar]) < now + AHEAD + 0.05) bar++;
    if (bar === bars.length) return;
    const to = Math.max(0, (r.jump ? r.jump.back : bar) - 4);
    r.jump = { bar, back: to, at: bars[bar], to: bars[to] };
  }
  update(now) {
    if (this.runs.length) this.larder.hold(teeth, now + 9); // one that waits for its only note is not thrown out meanwhile
    for (let k = this.runs.length - 1; k >= 0; k--) {
      // backwards: one that ends takes itself off the list
      const r = this.runs[k];
      if (!r.voice) continue;
      if (r.voice.gone) {
        this.stop(r);
        continue;
      }
      const { when, all, pace } = r.song;
      for (;;) {
        const n = r.notes[r.i],
          e = n ? n.eighth : all;
        if (r.jump && e >= r.jump.at) {
          r.t0 += (when(r.jump.at) - when(r.jump.to)) / r.rate;
          r.i = r.notes.findIndex((q) => q.eighth >= r.jump.to);
          r.jump = null;
          continue;
        }
        if (!n) break;
        const t = this.time(r, n.eighth);
        if (t > now + AHEAD) break;
        if (t > now - 0.05) this.pluck(r, n, t);
        r.i++;
      }
      if (r.works) {
        const e = this.beat(r, now),
          speed = r.spring ? pace / (when(e + 1) - when(e)) : 1;
        r.works.playbackRate.setTargetAtTime(Math.max(0.42, speed), now, 0.4);
      }
      const end = this.time(r, r.notes[r.notes.length - 1].eighth);
      if (!r.jump && r.i >= r.notes.length && now > end + 0.5 && r.works) {
        const w = r.works;
        r.works = null;
        w.playbackRate.setTargetAtTime(0.2, now, 0.25);
        w.stop(now + 0.9);
      }
      if (!r.jump && r.i >= r.notes.length && now > end + 4) this.stop(r);
    }
  }
  /** Which eighth is sounding. */
  beat(r, now) {
    let e = Math.max(0, r.notes[Math.min(r.i, r.notes.length - 1)].eighth - 1);
    while (e > 0 && this.time(r, e) > now) e--;
    return e;
  }
  pluck(r, n, t) {
    const { id, rate } = toothFor(n.midi),
      take = this.larder.take(id, t);
    if (!take) return;
    const f = FILED[n.midi],
      off = worn(n, r.i),
      left = n.hand === 'left',
      { ac } = this.voices;
    const at = t - PIN + off * 0.014 - (left ? 0.009 : 0),
      g = ac.createGain();
    g.gain.value = HANDS[n.hand] * f.level * (1 + off * 0.24);
    g.connect(r.voice.strip.level);
    const old = r.last.get(n.midi);
    if (old) old.gain.setTargetAtTime(0, Math.max(ac.currentTime, at + PIN - 0.014), 0.005); // the damper touches the tooth before the pin does
    const src = ac.createBufferSource();
    src.buffer = take;
    src.playbackRate.value = rate * 2 ** ((f.cents + off * 3) / 1200) * r.rate ** 0.5;
    src.connect(g);
    src.start(Math.max(ac.currentTime, at));
    src.last = g;
    r.last.set(n.midi, g);
    const v = r.voice;
    v.sources.push(src);
    src.onended = () => {
      const i = v.sources.indexOf(src);
      if (i >= 0) v.sources.splice(i, 1);
      g.disconnect();
      if (r.last.get(n.midi) === g) r.last.delete(n.midi);
    };
  }
  stop(r, seconds = 0.2) {
    r.over = true;
    const i = this.runs.indexOf(r);
    if (i >= 0) this.runs.splice(i, 1);
    if (r.voice) this.voices.drop(r.voice, seconds);
  }
  get playing() {
    return this.runs.some((r) => r.spring);
  }
}
