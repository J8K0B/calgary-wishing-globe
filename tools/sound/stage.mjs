// node tools/sound/stage.mjs      The stage without a sound card: an AudioContext of cardboard whose clock is turned by hand, and the real kitchen in a real thread.
// It is as strict as a browser (a level that is not a number, a cable pulled twice, a source started twice: all of them throw), so what passes here does
// not fail there. Checked: silence before the first touch, never more than 24 voices, every strip given back, the tune from end to end, an hour of the night, mute, captions.
import assert from 'node:assert/strict';
import { Worker as Thread } from 'node:worker_threads';
import { MAX } from '../../src/audio/voices.js';
import { FIRST, TABLE } from '../../src/audio/table.js';
import { NOTES, PHRASES } from '../../src/audio/tune.js';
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
  free = () => s.voices.strips.filter((x) => x.free).length;

// ---- before the first touch
s.play('sheep.bleat', { at: [0, 0, 0] });
s.duck(2);
s.prepare('dream');
s.update(camera, w);
const spring = s.loop('stream', { at: [1, -3, 4] });
assert.equal(Cardboard.made, 0, 'a context before the first touch');
assert(!s.ready && !s.muted);
assert.deepEqual(said, ['A sheep bleats']);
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
s.play('fox.yip', { at: [1, -2, 5] });
// asked for before anything is there: it jumps the queue
while (s.larder.orders.size) {
  await later(5);
  await pass(0.02);
}
assert([...at.keys()].indexOf('fox.yip') < 8, 'who waits for a sound is served first');
assert(s.air.n, 'the wind does not blow');
await pass(3);
assert(s.loops[0].voice, 'the loop asked for beforehand did not start');
const ready = `${at.size} sounds were ready ${Math.max(...at.values())} ms after the first touch, the wind after ${at.get('~hush.2')} ms`,
  all = s.voices.strips.length;
assert.equal(free(), all - 1);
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
assert.equal(free(), all - 1, 'a strip was not given back');
assert.equal(s.voices.live.length, 1);
spring.set({ gain: 0 });
await pass(2);
assert.equal(free(), all, 'a loop nobody hears keeps its strip');
spring.set({ gain: 1, at: { x: 0, y: -3, z: 5 } });
await pass(1);
assert.equal(free(), all - 1);
spring.stop(0.5);
await pass(1);
assert.equal(free(), all);
assert.equal(s.loops.length, 0);
s.play('steam');
while (s.larder.orders.size) await later(5);
await pass(0.2);
assert.equal(free(), all - 1);
await pass(4);
assert.equal(free(), all, 'a loop that was played, not looped, goes on');
// ---- the box: every note once, in time, slower at the end; and wound up again on the way
const tune = async (wind) => {
  s.prepare('musicbox.tune');
  while (s.larder.orders.size) await later(5);
  s.ac.started.length = 0;
  const from = s.ac.currentTime;
  s.play('musicbox.tune', { at: [0, -5.8, -10.4] });
  await later(5);
  if (wind) {
    await pass(wind);
    s.play('key.wind');
    while (s.larder.orders.size) await later(5);
  }
  await pass(60);
  assert(!s.box.playing, 'the box never stops');
  assert.equal(free(), all, 'the box keeps its strip');
  return s.ac.started.filter((x) => !x.loop && x.buffer.duration > 1.4).map((x) => x.from - from);
};
const once = await tune(0),
  again = await tune(12);
assert.equal(once.length, NOTES.length, 'notes were lost');
assert(once[once.length - 1] > 41 && once[once.length - 1] < 46);
assert(
  again.length > once.length + 12 && again[again.length - 1] > once[once.length - 1] + 7,
  'winding the key does not give it more time',
);
for (const phrase of Object.keys(PHRASES)) {
  s.prepare('musicbox.phrase', ['water.drop']);
  s.ac.started.length = 0;
  s.play('musicbox.phrase', { at: [0, 1, 3], phrase });
  await later(5);
  while (s.larder.orders.size) await later(5);
  await later(5);
  await pass(16);
  assert(s.ac.started.length >= 3, `${phrase} is silent`);
  assert.equal(free(), all, `${phrase} keeps its strip`);
}
// ---- an hour of the night: the far bell, the ice and the owl come now and then, and leave nothing behind
Object.assign(w, { quiet: false, river: { x: 0, z: 6, rx: 3, rz: 1, y: -3 }, owl: [4, -1, 7] });
const far = {},
  play = s.play;
s.play = function (n, o) {
  far[n] = (far[n] || 0) + 1;
  return play.call(this, n, o);
};
const cables = () => s.voices.strips.reduce((n, x) => n + x.level.to.size + x.pan.to.size, 0),
  was = cables();
for (let i = 0; i < 60; i++) {
  await pass(60);
  await later(1);
}
delete s.play;
w.quiet = true;
await pass(30);
assert(
  far['bell.temple'] >= 5 && far['bell.temple'] <= 16 && far['ice.sing'] >= 9 && far['owl.hoot'] >= 4,
  `far away: ${JSON.stringify(far)}`,
);
assert.equal(free(), all);
assert(cables() <= was + 2, 'cables are left lying about');
assert(s.ac.sources.size <= 4, 'sources go on for nobody');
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
  else if (what < 0.75) held.push(s.loop(any(['fire', 'stream', 'steam', 'wind', 'snow']), o));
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
while (s.larder.orders.size) await later(5);
await pass(600); // a tune at a tenth of its speed, asked for a minute ahead
assert.equal(free(), all, 'abuse costs a strip');
assert.equal(s.loops.length, 0);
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
assert.deepEqual(said, ['Hands clap before the shrine'], 'one line in two seconds');
assert.equal(s.voices.played, before);
clock += 2500;
s.play('clap', { caption: '' });
s.play('step.snow');
assert.equal(said.length, 1);
s.play('clap', { caption: 'two hands' });
assert.equal(said[1], 'Two hands');
clock += 9000;
said.length = 0;
for (const name of ['wood.hang', 'coin.toss', 'bell.suzu', 'wood.hang']) s.play(name);
clock += 2000;
await later(2100);
assert.deepEqual(said, ['Wooden plaques clack together', 'The shrine bell rattles'], 'what was loudest meanwhile is told next');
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
none.prepare('dream');
none.setMuted(false);
none.setMuted(true);
none.hide(true);
none.hide(false);
none.update(camera, w);
none.dispose();
assert(none.muted && !none.ready);
console.log(
  `the stage holds: ${ready};`,
  `${once.length} notes in the tune, ${again.length} when it is wound up on the way;`,
  `in an hour ${Object.entries(far)
    .map(([n, k]) => `${n} ${k}`)
    .join(', ')}`,
);
