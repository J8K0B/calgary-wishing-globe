// node tools/sound/stage.mjs      The stage without a sound card: an AudioContext of cardboard whose clock is turned by hand, and the real kitchen in a real thread.
// It is as strict as a browser (a level that is not a number, a cable pulled twice, a source started twice: all of them throw), so what passes here does
// not fail there. Checked: silence before the first touch, never more than 24 voices, every strip given back, both songs from end to end, an hour of the night, the
// room a sound is in, the shelves when every loop runs, a warm day, the last minutes of the year, mute, captions.
import assert from 'node:assert/strict';
import { Worker as Thread } from 'node:worker_threads';
import { MAX } from '../../src/audio/voices.js';
import { FIRST, LATER, LOOPS, TABLE } from '../../src/audio/table.js';
import { PHRASES, SONGS, TEETH, hz } from '../../src/audio/tune.js';
import { DOME, GROUND } from '../../src/core/layout.js';
import { Sound } from '../../src/audio/sound.js';

const fine = (...v) => {
  for (const x of v) if (!Number.isFinite(x)) throw new TypeError(`not a finite number: ${v.join(', ')}`);
};
class Param {
  constructor(v) {
    this.v = v;
  }
  get value() {
    return this.v;
  }
  set value(v) {
    fine(v);
    this.v = v;
  }
  setTargetAtTime(v, t, tau) {
    fine(v, t, tau);
    assert(t >= 0 && tau >= 0);
    this.v = v;
    return this;
  }
  setValueAtTime(v, t) {
    fine(v, t);
    assert(t >= 0);
    this.v = v;
    return this;
  }
  linearRampToValueAtTime(v, t) {
    return this.setValueAtTime(v, t);
  }
  cancelScheduledValues(t) {
    fine(t);
    return this;
  }
}
class Node {
  constructor(ac, params = {}) {
    this.ac = ac;
    this.to = new Set();
    for (const [k, v] of Object.entries(params)) this[k] = new Param(v);
  }
  connect(n) {
    assert(n instanceof Node && n.ac === this.ac, 'connected to something that is no node');
    this.to.add(n);
    return n;
  }
  disconnect(n) {
    if (!n) this.to.clear();
    else assert(this.to.delete(n), 'pulled a cable that was not there');
  }
}
class Source extends Node {
  start(at = 0, offset = 0) {
    fine(at, offset);
    assert(at >= 0 && offset >= 0 && this.from === undefined && this.buffer, 'a bad start');
    this.from = Math.max(at, this.ac.currentTime);
    this.end = this.loop ? Infinity : this.from + (this.buffer.duration - offset) / this.playbackRate.value;
    this.ac.sources.add(this);
    this.ac.started.push(this);
  }
  stop(at = 0) {
    fine(at);
    assert(this.from !== undefined, 'stopped before it was started');
    this.end = Math.min(this.end, Math.max(at, this.ac.currentTime));
  }
}
class Echo extends Node {
  set buffer(b) {
    assert.equal(b.sampleRate, this.ac.sampleRate, 'a convolver takes only the rate of its context');
    this.b = b;
  }
  get buffer() {
    return this.b;
  }
}
class Cardboard {
  constructor() {
    Cardboard.made++;
    this.sampleRate = 48000;
    this.currentTime = 0;
    this.state = 'suspended';
    this.sources = new Set();
    this.started = [];
    this.destination = new Node(this);
  }
  createGain() {
    return new Node(this, { gain: 1 });
  }
  createBiquadFilter() {
    return new Node(this, { frequency: 350, Q: 1, gain: 0, detune: 0 });
  }
  createStereoPanner() {
    return new Node(this, { pan: 0 });
  }
  createWaveShaper() {
    return new Node(this);
  }
  createConvolver() {
    return new Echo(this);
  }
  createDynamicsCompressor() {
    return new Node(this, { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 });
  }
  createBufferSource() {
    return Object.assign(new Source(this, { playbackRate: 1 }), { loop: false });
  }
  createBuffer(channels, length, sampleRate) {
    return {
      sampleRate,
      length,
      duration: length / sampleRate,
      copyToChannel(x, i) {
        assert(x.length === length && i < channels);
      },
    };
  }
  async resume() {
    this.state = 'running';
    this.onstatechange?.();
  }
  async suspend() {
    this.state = 'suspended';
    this.onstatechange?.();
  }
  async close() {
    this.state = 'closed';
  }
  turn(dt) {
    if (this.state !== 'running') return;
    this.currentTime += dt;
    for (const s of [...this.sources])
      if (s.end <= this.currentTime) {
        this.sources.delete(s);
        s.onended?.();
      }
  }
}
Cardboard.made = 0;
class Kitchen {
  // what a browser calls a Worker
  constructor(url) {
    this.t = new Thread(
      `const { parentPort: p, workerData: w } = require('node:worker_threads');
      globalThis.postMessage = (m, t) => p.postMessage(m, t); globalThis.addEventListener = (k, f) => p.on('message', (data) => f({ data }));
      import(w);`,
      { eval: true, workerData: url.href },
    );
  }
  addEventListener(k, f) {
    this.t.on(k, k === 'message' ? (data) => f({ data }) : f);
  }
  postMessage(m) {
    this.t.postMessage(m);
  }
  terminate() {
    this.t.terminate();
  }
}
let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
globalThis.AudioContext = Cardboard;
globalThis.Worker = Kitchen;
const said = [],
  warned = [];
console.warn = (t) => warned.push(t);
const later = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  camera = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 8, 1] } },
  w = { wind: 0.4, side: 0, pushX: 1, pushZ: 0, falling: 0.5, stir: 0, night: 1, quiet: true, toMidnight: 99 };
const s = new Sound({ say: (t) => said.push(t) }),
  pass = async (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 15) {
      clock += 1000 / 15;
      s.ac.turn(1 / 15);
      s.update(camera, w);
      await null;
      await null;
    }
  },
  free = () => s.voices.strips.filter((x) => x.free).length,
  cooked = async () => {
    while (s.larder.orders.size) await later(5);
  };

// ---- before the first touch
s.play('magpie', { at: [0, 0, 0] });
s.duck(2);
s.prepare('aurora');
s.update(camera, w);
const camp = s.loop('fire', { at: [1, -3, 4] });
assert.equal(Cardboard.made, 0, 'a context before the first touch');
assert(!s.ready && !s.muted);
assert.deepEqual(said, ['A magpie scolds']);
s.play('nonsense');
s.play('nonsense');
s.loop('nonsense').stop();
assert.equal(warned.length, 1, 'unknown names warn once');
// ---- the first touch
s.unlock();
s.unlock();
await null;
assert.equal(Cardboard.made, 1);
assert(s.ready);
const t0 = Date.now(),
  at = new Map(),
  arrive = s.larder.arrive.bind(s.larder);
s.larder.arrive = (d) => {
  const n = s.larder.orders.get(d.id)?.name;
  if (!at.has(n)) at.set(n, Date.now() - t0);
  arrive(d);
};
s.play('coyote.yip', { at: [1, -2, 5] });
// asked for before anything is there: it jumps the queue
while (s.larder.orders.size) {
  await later(5);
  await pass(0.02);
}
assert([...at.keys()].indexOf('coyote.yip') < 8, 'who waits for a sound is served first');
assert(s.air.n, 'the wind does not blow');
await pass(3);
assert(s.loops[0].voice, 'the loop asked for beforehand did not start');
const by = (list) => Math.max(...list.map((n) => at.get(n))),
  ready = `${FIRST.length} sounds were ready ${by(FIRST)} ms after the first touch, the wind after ${at.get('~hush.2')} ms, the horn after ${at.get('goal.horn')} ms, the ${LATER.length} big ones after ${by(LATER)} ms`,
  // the river, the city and the skaters have a strip each for as long as they can be heard
  places = () => s.air.places.filter((l) => l.voice).length,
  all = () => s.voices.strips.length - places();
assert.equal(places(), 3, 'the river, the city and the rink are silent');
assert.equal(free(), all() - 1);
// ---- a crowd
const crowd = Object.keys(TABLE).filter((n) => FIRST.includes(n));
for (let i = 0; i < 200; i++) {
  s.play(crowd[i % crowd.length], {
    at: i % 3 ? [Math.sin(i), -2, Math.cos(i) * 5] : null,
    gain: 0.4 + (i % 7) / 7,
    rate: 0.8 + (i % 5) / 10,
  });
  assert(s.voices.live.length <= MAX, `${s.voices.live.length} voices`);
  if (i % 9 === 0) await pass(0.07);
}
assert(s.voices.stolen > 0, 'nobody gave way');
s.play('clap', { at: { x: 1, y: 2, z: 3 }, gain: NaN });
s.play('clap', { at: [NaN, 0, 0], rate: 0 });
await pass(9);
assert.equal(free(), all() - 1, 'a strip was not given back');
assert.equal(s.voices.live.length, 1 + places());
camp.set({ gain: 0 });
await pass(2);
assert.equal(free(), all(), 'a loop nobody hears keeps its strip');
camp.set({ gain: 1, at: { x: 0, y: -3, z: 5 } });
await pass(1);
assert.equal(free(), all() - 1);
camp.stop(0.5);
await pass(1);
assert.equal(free(), all());
assert.equal(s.loops.length, 0);
s.play('steam');
while (s.larder.orders.size) await later(5);
await pass(0.2);
assert.equal(free(), all() - 1);
await pass(4);
assert.equal(free(), all(), 'a loop that was played, not looped, goes on');
// ---- the box: every note once, in time and in tune, slower at the end; and wound up again on the way
const tune = async (name, wind, busy) => {
  s.prepare(name);
  await cooked();
  const { notes, when } = SONGS[name],
    tooth = new Map(TEETH.flatMap((t) => s.larder.shelf(t.id).takes.map((q) => [q.buffer, hz(t.midi)])));
  s.ac.started.length = 0;
  const from = s.ac.currentTime;
  s.play(name, { at: [0, -5.8, -10.4] });
  await later(5);
  if (wind) {
    await pass(wind);
    s.play('key.wind');
    await cooked();
  }
  // it is midnight, and the whole town wants something: a tooth that waits for its one high note must not be thrown out meanwhile
  if (busy) {
    await pass(busy);
    s.prepare(Object.keys(TABLE));
    await cooked();
  }
  await pass(60);
  assert(!s.box.playing, 'the box never stops');
  assert.equal(free(), all(), 'the box keeps its strip');
  const got = s.ac.started
    .filter((x) => tooth.has(x.buffer))
    .map((x) => ({ t: x.from - from - 0.35, f: tooth.get(x.buffer) * x.playbackRate.value }));
  if (!wind)
    notes.forEach((n, i) => {
      const { t, f } = got[i];
      assert(Math.abs(t - when(n.eighth)) < 0.05, `${name}: ${n.name} comes at ${t.toFixed(2)}, not at ${when(n.eighth).toFixed(2)}`);
      assert(Math.abs(1200 * Math.log2(f / hz(n.midi))) < 12, `${name}: ${n.name} is ${f.toFixed(1)} Hz`);
    });
  return got.map((x) => x.t);
};
const once = await tune('musicbox.tune', 0),
  again = await tune('musicbox.tune', 12),
  auld = await tune('musicbox.auld', 0, 5);
assert.equal(once.length, SONGS['musicbox.tune'].notes.length, 'notes were lost');
assert.equal(auld.length, SONGS['musicbox.auld'].notes.length, 'notes of the old year were lost');
assert(once[once.length - 1] > 41 && once[once.length - 1] < 46);
assert(
  again.length > once.length + 12 && again[again.length - 1] > once[once.length - 1] + 7,
  'winding the key does not give it more time',
);
// one song at a time
s.play('musicbox.tune');
await pass(3);
s.play('musicbox.auld');
await pass(3);
assert.equal(s.box.runs.length, 1, 'two songs at once');
await pass(60);
for (const phrase of Object.keys(PHRASES)) {
  s.prepare('musicbox.phrase', ['drop']);
  s.ac.started.length = 0;
  s.play('musicbox.phrase', { at: [0, 1, 3], phrase });
  await later(5);
  while (s.larder.orders.size) await later(5);
  await later(5);
  await pass(6 + (PHRASES[phrase][1] - PHRASES[phrase][0]) * SONGS['musicbox.tune'].pace);
  assert(s.ac.started.length >= 3, `${phrase} is silent`);
  assert.equal(free(), all(), `${phrase} keeps its strip`);
}
// ---- where a sound is: under the roof of the Dome it gets the answer of a hall, in the snow next to none, and with the hands of whoever stands there it is the same
const strike = async (name, at) => {
    s.play(name, { at });
    await cooked();
    await pass(0.1);
    const v = s.voices.live.findLast((x) => x.name === name);
    return v && { to: v.strip.airTo, cut: v.strip.low.frequency.value, level: v.strip.level.gain.value };
  },
  inside = [DOME.x, GROUND + 0.4, DOME.z],
  street = [3, GROUND + 0.4, 5],
  stand = ([x, y, z]) => camera.matrixWorld.elements.splice(12, 3, x, y, z);
stand([1, GROUND + 0.5, 5]);
// (never assert.equal on nodes: it would write down everything that hangs on them)
assert((await strike('clap', inside)).to === s.mixer.hall, 'the Dome does not answer');
assert((await strike('clap', street)).to === s.mixer.snow, 'the street sounds like a hall');
const walled = await strike('puck.hit', inside),
  windy = s.air.n.out.value;
w.open = 1;
const open = await strike('puck.hit', inside);
w.open = 0;
assert(open.cut > 3 * walled.cut, 'a wall keeps nothing back');
stand([DOME.x + 1, GROUND + 0.6, DOME.z + 1]);
await pass(1);
assert((await strike('paper', null)).to === s.mixer.hall, 'one stands in the hall, and it is not there');
assert((await strike('puck.hit', inside)).cut > 3 * walled.cut);
assert(s.air.n.out.value < 0.4 * windy, 'the wind blows through the roof');
stand([0, 0, 8]);
await pass(4);
// what cracks will be mended, and that sound takes a while to make
s.play('glass.crack');
await cooked();
assert(s.larder.shelf('glass.mend').takes.length, 'nobody has thought of the silver');
await pass(4);
// a whoosh with a place is a swish of air, without one the whole globe is shaken
s.play('whoosh', { at: street });
s.play('whoosh');
await cooked();
await pass(0.1);
assert(s.voices.live.some((v) => v.name === 'swish') && s.voices.live.some((v) => v.name === 'whoosh'));
await pass(5);
// ---- a loop that is prepared is there at once, and can run faster
s.prepare('gallop');
assert(s.larder.orders.size >= LOOPS.gallop.length || LOOPS.gallop.every(([n]) => s.larder.shelf(n).takes.length));
await cooked();
const race = s.loop('gallop', { at: street, gain: 0.8, rate: 0.8 });
await pass(0.2);
const legs = race.voice.sources.map((x) => x.playbackRate.value);
race.set({ rate: 1.2 });
await pass(0.2);
race.voice.sources.forEach((x, i) => assert(Math.abs(x.playbackRate.value / legs[i] - 1.5) < 0.01, 'the horses do not run faster'));
race.stop();
await pass(1);
// ---- the finished globe: every loop there is runs, and people ask for one of everything. What was made first is still there after that, above all the horn,
// which nobody can wait for. (It once was not: the loops had filled the shelves, and at midnight the horn had to be made first and came to nothing.)
const town = Object.keys(LOOPS).map((n) => s.loop(n, { at: street, gain: 0.3 }));
await pass(0.2);
await cooked();
await pass(0.2);
assert(
  town.every((l) => l.voice),
  `silent: ${town.filter((l) => !l.voice).map((l) => l.name)}`,
);
for (const n of Object.keys(TABLE)) {
  s.prepare(n);
  await cooked();
}
for (const n of FIRST) assert(s.larder.shelf(n).takes.length, `${n} was thrown out`);
for (const l of town) for (const [n] of LOOPS[l.name]) assert(s.larder.shelf(n).takes.length, `${n} is playing and was thrown out`);
s.play('goal.horn', { at: inside });
assert(
  s.voices.live.some((v) => v.name === 'goal.horn'),
  'a goal, and no horn',
);
const most = s.larder.bytes;
assert(most < 66e6, `${(most / 1e6).toFixed(0)} MB of sounds are kept`);
for (const l of town) l.stop();
await pass(9);
assert.equal(free(), all());
// ---- a warm wind that lasts all day; while somebody shows one, his is the one that is heard
w.warm = 0.7;
s.prepare('chinook');
await cooked();
await pass(1);
assert(s.air.warm.voice, 'a chinook makes no sound');
const shown = s.loop('chinook', { gain: 0.5 });
await pass(1);
assert(shown.voice && !s.air.warm.voice, 'two chinooks at once');
shown.stop();
w.warm = 0;
await pass(8);
assert.equal(places(), 3);
// ---- an hour of the night: a freight train, two coyotes, the ice and the owl come now and then, and leave nothing behind
Object.assign(w, { quiet: false, river: { x: 0, z: 6, rx: 3, rz: 1, y: -3 }, owl: [4, -1, 7] });
let far = {};
const play = s.play;
s.play = function (n, o) {
  far[n] = (far[n] || 0) + 1;
  return play.call(this, n, o);
};
const cables = () => s.voices.strips.reduce((n, x) => n + x.level.to.size + x.pan.to.size, 0),
  was = cables(),
  hour = async (minutes = 60) => {
    far = {};
    for (let i = 0; i < minutes; i++) {
      await pass(60);
      await later(1);
    }
    return far;
  },
  night = await hour(),
  between = (n, a, b) => assert(n >= a && n <= b, `far away: ${JSON.stringify(night)}`);
between(night['train.far'], 5, 14);
between(night['coyote.howl'], 12, 32);
between(night['ice.sing'], 9, 34);
between(night['owl.hoot'], 4, 15);
// by day the hills are quiet, and nobody calls into the last minutes of the year
w.night = 0;
const day = await hour(20);
assert(!day['coyote.howl'] && !day['owl.hoot'] && !day['train.far'], `by day: ${JSON.stringify(day)}`);
Object.assign(w, { night: 1, toMidnight: 0.05 });
const last = await hour(20);
assert(!last['coyote.howl'] && !last['train.far'], `before midnight: ${JSON.stringify(last)}`);
w.toMidnight = 99;
delete s.play;
w.quiet = true;
await pass(30);
assert.equal(free(), all());
assert(cables() <= was + 2, 'cables are left lying about');
assert(s.ac.sources.size <= 4 + 2 * places(), 'sources go on for nobody');
// ---- everything wrong at once: whatever the others hand over, nothing throws and nothing is lost
const odd = [
    undefined,
    null,
    NaN,
    Infinity,
    -Infinity,
    -1,
    0,
    1e9,
    0.3,
    1,
    '1',
    {},
    [],
    [1, NaN, 2],
    [0, -2, 5],
    { x: 1, y: 2, z: 3 },
    { x: 1 },
  ],
  any = (list) => list[Math.floor(Math.random() * list.length)];
const every = Object.keys(TABLE),
  held = [];
w.quiet = true;
for (let i = 0; i < 1500; i++) {
  const o = { at: any(odd), gain: any(odd), rate: any(odd), delay: any(odd), phrase: any(odd) },
    what = Math.random();
  if (what < 0.6) s.play(any(every), o);
  else if (what < 0.75) held.push(s.loop(any(Object.keys(LOOPS)), o));
  else if (what < 0.9) any(held)?.set(o);
  else if (what < 0.95) s.duck(any(odd));
  else any(held)?.stop(any(odd));
  if (i % 5) continue;
  await later(1);
  camera.matrixWorld.elements[12] = Math.random() < 0.1 ? NaN : Math.random() * 30;
  w.wind = any([0, 0.5, 1.6, NaN, undefined]);
  await pass(0.2);
}
camera.matrixWorld.elements[12] = 0;
w.wind = 0.4;
for (const l of held) l.stop();
await cooked();
await pass(600); // a tune at a tenth of its speed, asked for a minute ahead
assert.equal(free(), all(), 'abuse costs a strip');
assert.equal(s.loops.length, 0);
assert(s.larder.bytes < 66e6, `${(s.larder.bytes / 1e6).toFixed(0)} MB of sounds are kept`);
// ---- silence, sleep, and what is read instead
s.setMuted(true);
assert(s.muted && !s.ready && s.mixer.master.gain.value === 0);
s.sleep(10);
await later(30);
assert.equal(s.ac.state, 'suspended');
clock += 5000;
said.length = 0;
const before = s.voices.played;
s.play('clap');
s.play('chime');
clock += 1000;
s.play('clap');
assert.deepEqual(said, ['Hands clap'], 'one line in two seconds');
assert.equal(s.voices.played, before);
clock += 2500;
s.play('clap', { caption: '' });
s.play('step.snow');
assert.equal(said.length, 1);
s.play('clap', { caption: 'two hands' });
assert.equal(said[1], 'Two hands');
clock += 9000;
said.length = 0;
for (const name of ['wood.knock', 'coin.toss', 'goal.horn', 'wood.knock']) s.play(name);
clock += 2000;
await later(2100);
assert.deepEqual(said, ['A knock on wood', 'The goal horn goes off'], 'what was loudest meanwhile is told next');
s.unlock();
assert(s.muted, 'a touch must not undo a mute');
s.setMuted(false);
await null;
assert(s.ready && s.mixer.master.gain.value === 1);
s.hide(true);
await later(400);
assert.equal(s.ac.state, 'suspended');
s.unlock();
assert.equal(s.ac.state, 'suspended');
s.hide(false);
await null;
assert(s.ready);
s.dispose();
s.play('clap');
s.loop('fire').stop();
s.unlock();
s.update(camera, w);
// ---- a browser that knows nothing of all this
delete globalThis.AudioContext;
const none = new Sound({});
none.unlock();
none.play('clap');
none.loop('fire').set({ gain: 1 });
none.duck(1);
none.prepare('aurora');
none.setMuted(false);
none.setMuted(true);
none.hide(true);
none.hide(false);
none.update(camera, w);
none.dispose();
assert(none.muted && !none.ready);
console.log(
  `the stage holds: ${ready};`,
  `${once.length} notes in the tune, ${again.length} when it is wound up on the way, ${auld.length} for the old year;`,
  `${(most / 1e6).toFixed(0)} MB of sound when every loop runs;`,
  `in an hour of the night ${Object.entries(night)
    .map(([n, k]) => `${n} ${k}`)
    .join(', ')}`,
);
