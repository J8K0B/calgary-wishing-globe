import { Matrix4, Vector3 } from 'three';
import { cook } from '../../src/audio/recipes/cook.js';
import { Sound } from '../../src/audio/sound.js';
import { Mixer } from '../../src/audio/mixer.js';
import { Voices } from '../../src/audio/voices.js';
import { Air } from '../../src/audio/air.js';
import { Box } from '../../src/audio/box.js';
import { TABLE } from '../../src/audio/table.js';

// The workbench: renders a scene through the very same chain into memory, faster than time, to be measured and looked at. The app never imports this file.
//   const { left, right, rate } = await render({ seconds: 4, camera: [0, 0, 46], play: [{ t: .1, name: 'magpie', at: [-1, -2.9, 7] }] })
//   camera: [x, y, z], or t => [x, y, z]     weather: null for none, or { wind, falling, ... } as in air.js     loops: [{ name, at, gain }]
class Bench {
  // a kitchen that has everything ready
  constructor(ac, seed) {
    this.ac = ac;
    this.seed = seed;
    this.shelves = new Map();
  }
  take(name) {
    let s = this.shelves.get(name);
    const row = TABLE[name]?.[2] || {};
    if (!s || (!name.startsWith('~') && s.plays >= (row.uses || 3))) {
      const t = cook(name, (this.seed += 7919), this.ac.sampleRate),
        b = this.ac.createBuffer(t.channels.length, t.channels[0].length, t.rate);
      t.channels.forEach((c, i) => b.copyToChannel(c, i));
      s = { b, plays: 0 };
      this.shelves.set(name, s);
    }
    s.plays++;
    return s.b;
  }
  fetch(name) {
    return Promise.resolve(this.take(name));
  }
  prepare() {}
  hold() {}
  close() {}
}
export async function render({
  seconds = 3,
  rate = 48000,
  camera = [0, 1, 8],
  look = [0, -2, 0],
  play = [],
  loops = [],
  weather = null,
  duck = [],
  seed = 1,
  wind = 0,
  pace = 15,
}) {
  const ac = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate),
    s = new Sound({});
  s.ac = ac;
  Object.defineProperty(s, 'awake', { value: true });
  s.mixer = new Mixer(ac);
  s.voices = new Voices(s.mixer);
  s.larder = new Bench(ac, seed);
  s.air = new Air(s.voices, s.larder);
  s.box = new Box(s.voices, s.larder);
  s.mixer.world.gain.value = 1;
  if (!weather) s.air.update = () => {};
  else Object.assign(s.air.wait, weather.wait);
  for (const [n, k] of [
    ['snow', '~ir.snow'],
    ['hall', '~ir.hall'],
    ['valley', '~ir.valley'],
    ['study', '~ir.room'],
  ])
    s.mixer.echo(n, s.larder.take(k));
  const cam = { matrixWorld: new Matrix4() },
    up = new Vector3(0, 1, 0),
    p = new Vector3(),
    q = new Vector3(),
    aim = (t) => {
      p.set(...(typeof camera === 'function' ? camera(t) : camera));
      cam.matrixWorld.lookAt(p, q.set(...look), up).setPosition(p);
    };
  const w = { wind, side: 0, falling: 0.5, stir: 0, warm: 0, night: 1, quiet: false, toMidnight: 99, out: 1, ...(weather || {}) },
    todo = [...play].sort((a, b) => a.t - b.t),
    step = 128 * Math.round(rate / pace / 128);
  let most = 0;
  for (const l of loops) s.loop(l.name, l);
  aim(0);
  const tick = (t) => {
    aim(t);
    if (weather?.at) Object.assign(w, weather.at(t));
    while (todo.length && todo[0].t <= t + step / rate) {
      const { name, t: when, ...o } = todo.shift();
      s.play(name, { ...o, delay: Math.max(0, when - t) });
    }
    while (duck.length && duck[0][0] <= t) s.duck(duck.shift()[1]);
    s.update(cam, w);
    most = Math.max(most, s.voices.live.length);
  };
  tick(0);
  s.mixer.out = -1;
  s.mixer.glass(Math.min(1, Math.max(0, (p.length() - 9.2) / 1.7)), 0, 0);
  for (let i = step; i < ac.length; i += step)
    ac.suspend(i / rate).then(async () => {
      await null;
      tick(i / rate);
      await null;
      await null;
      ac.resume();
    });
  const b = await ac.startRendering();
  return {
    left: b.getChannelData(0),
    right: b.getChannelData(1),
    rate,
    most,
    stolen: s.voices.stolen,
    played: s.voices.played,
    squeeze: s.mixer.limit.reduction,
  };
}
/** As text, so that a test browser can hand it over. */
export function pack({ left, right, rate, ...rest }) {
  const x = new Float32Array(left.length * 2);
  for (let i = 0; i < left.length; i++) {
    x[i * 2] = left[i];
    x[i * 2 + 1] = right[i];
  }
  const b = new Uint8Array(x.buffer);
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
  return { rate, data: btoa(s), ...rest };
}
