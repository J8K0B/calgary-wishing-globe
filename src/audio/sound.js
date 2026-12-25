import { TABLE, LOOPS, FIRST, LATER, ALSO } from './table.js';
import { Mixer } from './mixer.js';
import { Voices, Loop } from './voices.js';
import { Larder } from './larder.js';
import { Air } from './air.js';
import { Box } from './box.js';
import { ear, listen, place, within } from './place.js';

// The sound of the globe, for whoever needs it: play, loop, unlock, setMuted, duck, prepare. It knows nothing of three.js or of the rest of the page.
// Nothing exists before the first touch: no context, no worker, no buffer. A browser without Web Audio gets the same object, and silence.
const REST = 20000,
  HUSH = 0.3; // muted this long (ms), the sound card is let go; seconds to fade out when the page is hidden
const BOXED = new Set(['musicbox.tune', 'musicbox.auld', 'musicbox.phrase']); // played by the box, tooth by tooth
const LOUD = 0.35,
  spot = { level: 1, cut: 0, pan: 0, far: 0 };

/** [x, y, z] or anything with x, y and z; null when it is neither. */
const spotOf = (at) => {
  const p = at && at.x !== undefined ? [at.x, at.y, at.z] : at;
  return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]) ? p : null;
};

/** The browser cuts a long echo into spectra when it gets it, on the main thread: some milliseconds that should not fall into a picture. */
const idle = (f) => (globalThis.requestIdleCallback ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 50));

export class Sound {
  /** say(text): a caption. changed(muted). calm(): true when sudden sounds should be softened. */
  constructor({ muted = false, say = () => {}, changed = () => {}, calm = () => false } = {}) {
    this.Context = globalThis.AudioContext || globalThis.webkitAudioContext || null;
    this.off = muted;
    this.say = say;
    this.changed = changed;
    this.calm = calm;
    this.ac = null;
    this.hidden = false;
    this.loops = [];
    this.unknown = new Set();
    this.spoken = { at: -1e9, text: '', since: -1e9 };
    this.timer = 0;
    this.last = 0;
    this.down = false;
    this.fresh = false;
    this.leisure = false;
  }
  get ready() {
    return this.awake && !this.off;
  }
  get awake() {
    return !!this.ac && this.ac.state === 'running';
  }
  get muted() {
    return this.off || !this.Context;
  }

  // ---- the switch --------------------------------------------------------------------------------
  /** Call it from a tap or a key. Harmless at any other time, and as often as one likes. */
  unlock() {
    if (!this.Context || this.off || this.hidden) return;
    if (!this.ac) {
      const ua = globalThis.navigator?.userActivation;
      if (ua && !ua.hasBeenActive) return; // a context made too early is only good for a warning
      // the ring switch of a phone keeps its say, and the visitor's own music goes on
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'ambient';
      } catch {
        /* not settable */
      }
      try {
        this.ac = new this.Context({ latencyHint: 'balanced' });
      } catch {
        try {
          this.ac = new this.Context();
        } catch {
          this.Context = null;
          this.changed(true);
          return;
        }
      }
      this.build(this.ac);
    }
    this.wake();
  }
  build(ac) {
    this.mixer = new Mixer(ac);
    this.voices = new Voices(this.mixer);
    this.larder = new Larder(ac.sampleRate, (chs, rate) => {
      const b = ac.createBuffer(chs.length, chs[0].length, rate);
      chs.forEach((c, i) => b.copyToChannel(c, i));
      return b;
    });
    this.larder.playing = () => this.voices.playing();
    this.air = new Air(this.voices, this.larder);
    this.box = new Box(this.voices, this.larder);
    this.larder.prepare(FIRST);
    for (const name of ['snow', 'study', 'hall', 'valley'])
      this.larder.fetch(`~ir.${name === 'study' ? 'room' : name}`).then((b) => {
        if (b) idle(() => this.mixer?.echo(name, b));
      });
    const g = this.mixer.world.gain;
    g.setValueAtTime(0, ac.currentTime);
    this.fresh = true;
    ac.onstatechange = () => {
      if (ac.state === 'running') this.open();
    };
  }
  /** The context runs for the first time: two seconds until the world can be heard. */
  open() {
    if (!this.fresh || !this.mixer) return;
    this.fresh = false;
    const g = this.mixer.world.gain,
      t = this.ac.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(1, t + 2);
  }
  wake() {
    const { ac } = this;
    if (!ac || this.off || this.hidden) return;
    clearTimeout(this.timer);
    this.timer = 0;
    if (ac.state !== 'running' && ac.state !== 'closed') ac.resume()?.catch?.(() => {});
    else this.open();
    const g = this.mixer.master.gain,
      t = ac.currentTime;
    if (this.down) {
      this.down = false;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(1, t, 0.25);
    }
  }
  /** Fade out, and after a while let the hardware sleep. */
  sleep(after) {
    const { ac } = this;
    if (!ac) return;
    const t = ac.currentTime,
      g = this.mixer.master.gain;
    this.down = true;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0, t, HUSH / 5);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.down && ac.state === 'running') ac.suspend()?.catch?.(() => {});
    }, after);
  }
  setMuted(on) {
    on = !!on;
    if (on === this.off) return;
    this.off = on;
    if (on) this.sleep(REST);
    else this.unlock();
    this.changed(this.muted);
  }
  /** The tab went away, or came back. */
  hide(on) {
    this.hidden = on;
    if (on) this.sleep(HUSH * 1000 + 60);
    else this.wake();
  }

  // ---- for everyone ------------------------------------------------------------------------------
  play(name, { at = null, gain = 1, rate = 1, delay = 0, caption, ...more } = {}) {
    name = ALSO[name] || name;
    const row = TABLE[name];
    if (!row) {
      if (!this.unknown.has(name)) {
        this.unknown.add(name);
        console.warn(`[audio] there is no sound called "${name}"`);
      }
      return;
    }
    at = spotOf(at);
    if (name === 'whoosh' && at) return this.play('swish', { at, gain, rate, delay, caption, ...more }); // without a place it is the whole globe that is shaken
    gain = within(gain, 0, 4, 0);
    this.caption(row, name, at, gain, caption);
    if (!(gain > 0) || !this.ac || this.off || this.hidden || !(this.awake || this.fresh)) return; // a clock that stands still would save everything up
    rate = within(rate, 0.1, 8, 1);
    delay = within(delay, 0, 60, 0);
    if (row[2].sudden && this.calm()) gain *= row[2].sudden;
    if (LOOPS[name]) return this.stretch(name, { at, gain, rate });
    if (name === 'musicbox.phrase')
      return void this.box.play(name, { at, gain, rate, delay, phrase: more.phrase || 'motto', hands: more.hands, side: more.side });
    if (BOXED.has(name)) return void this.box.play(name, { at, gain, rate, delay, side: 'room' });
    if (name === 'key.wind') {
      this.box.prepare();
      this.box.rewind(this.ac.currentTime);
    }
    if (name === 'glass.crack') this.larder.prepare(['glass.mend']); // somebody will come and mend it
    const now = this.ac.currentTime,
      take = this.larder.take(name, now),
      o = {
        at,
        gain: gain * 10 ** ((Math.random() - 0.5) * 0.12),
        rate: rate * 2 ** (((Math.random() * 2 - 1) * (row[2].vary ?? 35)) / 1200),
        delay,
        ...more,
      };
    if (take) return this.strike(name, take, o);
    // it is still being made
    this.larder.fetch(name, now).then((t) => {
      if (!t || !this.ac || this.off) return;
      const waited = this.ac.currentTime - now;
      if (waited > delay + (row[2].late ?? 0.35)) return;
      o.delay = Math.max(0, delay - waited);
      this.strike(name, t, o);
    });
  }
  strike(name, take, o) {
    const v = this.voices.play(name, take, o);
    if (!v) return;
    const { duck } = v.row;
    if (duck && v.level > LOUD) this.mixer.duck(duck * Math.min(1, 0.4 + v.level), v.from); // for the horn from close by, not from across the river
    if (o.top || o.tail) {
      if (o.top) v.top = o.top;
      v.deep = o.tail || 1;
      this.voices.aim(v, this.ac.currentTime, 0);
    }
  }
  /** A few seconds of something that otherwise goes on for ever. */
  stretch(name, { at, gain, rate }) {
    const now = this.ac.currentTime;
    Promise.all(LOOPS[name].map(([n]) => this.larder.fetch(n, now))).then((got) => {
      if (got.some((b) => !b) || !this.ac || this.off) return;
      const v = this.voices.run(
        name,
        LOOPS[name].map(([, share, speed, filter], i) => [got[i], share, speed, filter]),
        { at, gain, rate, rise: 0.25 },
      );
      if (v) {
        v.held = false;
        v.long = 6;
        v.from = this.ac.currentTime;
        v.leave = v.from + 1.9;
      }
    });
  }
  loop(name, o = {}) {
    if (!LOOPS[name]) {
      if (!this.unknown.has(name)) {
        this.unknown.add(name);
        console.warn(`[audio] there is no loop called "${name}"`);
      }
      return { set() {}, stop() {} };
    }
    const l = new Loop(name, { ...o, at: spotOf(o.at) }),
      stop = l.stop.bind(l);
    l.stop = (s) => {
      stop(s);
      const i = this.loops.indexOf(l);
      if (i >= 0) this.loops.splice(i, 1);
    };
    this.loops.push(l);
    return l;
  }
  duck(seconds = 2) {
    if (this.mixer) this.mixer.duck(within(seconds, 0.2, 30, 2), this.ac.currentTime);
  }
  /** Something is about to be needed: have it made now. */
  prepare(...names) {
    names = names.flat().map((n) => ALSO[n] || n);
    if (names.some((n) => BOXED.has(n))) this.box?.prepare();
    this.larder?.prepare(names.flatMap((n) => (LOOPS[n] ? LOOPS[n].map(([part]) => part) : TABLE[n] && !BOXED.has(n) ? [n] : [])));
  }

  /** What cannot be heard can be read. At most one line every two seconds; of what sounds meanwhile the loudest is told after it, so that the goal horn
   *  is not lost behind the ticket that has just been torn. Lines that come of themselves are not repeated within eight seconds, nor written for what is too soft to notice. */
  caption(row, name, at, gain, text) {
    const own = typeof text === 'string';
    text = own ? text.trim() : row[1];
    if (!text) return;
    const now = performance.now(),
      s = this.spoken;
    if (!own && text === s.text && now - s.since < 8000) return;
    const loud = own ? 0 : row[0] + 20 * Math.log10(Math.max(1e-5, gain * place(spot, at, row[2].carry).level));
    if (loud < -52) return;
    const tell = (t) => {
      const n = performance.now();
      if (t !== s.text) s.since = n;
      s.text = t;
      s.at = n;
      s.next = null;
      this.say(t[0].toUpperCase() + t.slice(1));
    };
    if (now - s.at >= 2000) {
      clearTimeout(s.timer);
      tell(text);
      return;
    }
    if (s.next && loud <= s.next.loud) return;
    s.next = { text, loud };
    clearTimeout(s.timer);
    s.timer = setTimeout(
      () => {
        if (s.next) tell(s.next.text);
      },
      2000 - (now - s.at),
    );
  }

  // ---- fifteen times a second --------------------------------------------------------------------
  /** camera: anything with a matrixWorld. w: see air.js. */
  update(camera, w) {
    listen(camera);
    ear.open = w.open || 0;
    const { ac } = this;
    if (!this.awake || this.hidden) return;
    const now = ac.currentTime,
      dt = Math.min(0.5, Math.max(0, now - this.last));
    this.last = now;
    this.mixer.glass(ear.out, now);
    w.out = ear.out;
    if (w.pushX !== undefined) w.side = w.pushX * ear.rx + w.pushZ * ear.rz;
    this.air.update(now, dt, w, this);
    for (const l of this.loops) l.update(this.voices, this.larder, now);
    this.box.update(now);
    this.voices.update(now);
    if (!this.leisure && this.larder.idle) {
      this.leisure = true;
      this.larder.prepare(LATER);
    }
  }
  dispose() {
    clearTimeout(this.timer);
    this.larder?.close();
    this.air?.dispose();
    this.mixer?.dispose();
    if (this.ac && this.ac.state !== 'closed') this.ac.close()?.catch?.(() => {});
    this.ac = this.mixer = this.voices = this.larder = this.air = this.box = null;
    this.loops.length = 0;
    this.Context = null;
  }
}
