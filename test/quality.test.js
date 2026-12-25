import test from 'node:test';
import assert from 'node:assert/strict';
import { Quality, TIERS, STEPS, remember, settingsFor } from '../src/core/quality.js';

// The governor against made-up devices: a device is a function from the settings in force to the milliseconds a frame takes.
const bus = () => {
  const heard = {};
  return {
    heard: [],
    on(k, f) {
      (heard[k] ??= []).push(f);
    },
    emit(k, d) {
      this.heard.push([k, d]);
      heard[k]?.forEach((f) => f(d));
    },
  };
};
const noise = (() => {
  let a = 7;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
})();
/** Work a frame needs at given settings, relative to the untouched tier = 1. */
const load = (s, t) =>
  0.3 +
  0.1 * (s.flakes / TIERS[t].flakes) +
  0.1 * (s.shadow / TIERS[t].shadow) +
  0.16 * (s.dof / Math.max(1, TIERS[t].dof)) +
  0.09 * (s.msaa / 4) +
  0.25 * s.scale * s.scale;

function drive(q, seconds, frame) {
  let t = 0,
    i = 0;
  const steps = [q.step];
  while (t < seconds * 1000) {
    const ms = frame(q, t, i++);
    q.sample(ms);
    t += ms;
    if (steps.at(-1) !== q.step) steps.push(q.step);
  }
  return steps;
}
const device =
  (cost, { hz = 60, heat = () => 1 } = {}) =>
  (q, t) => {
    const beat = 1000 / hz;
    if (q.resting > 0) return beat;
    const work = cost * load(q.s, q.tier) * heat(t) * (0.96 + noise() * 0.08);
    return Math.max(1, Math.ceil(work / beat - 0.02)) * beat + (noise() - 0.5) * 0.6; // a frame waits for the next beat of the screen
  };
const make = (tier = 'medium', o = {}) => {
  const b = bus(),
    q = new Quality(b, { tier, pinned: false, ...o });
  b.emit('entered');
  return q;
};

test('a fast device is left alone', () => {
  const q = make('high');
  assert.deepEqual(drive(q, 600, device(12)), [0]);
});
test('120 Hz: sixty a second are enough, missing every other beat is no reason to act', () => {
  const q = make('high');
  assert.deepEqual(drive(q, 300, device(13, { hz: 120 })), [0]);
});
test('90 Hz at 45 a second is too slow', () => {
  const q = make('high');
  drive(q, 60, device(16, { hz: 90 }));
  assert.ok(q.step > 0);
});

test('a slow device steps down in order: flakes, shadows, effects, resolution, and then stops', () => {
  const q = make('high'),
    seen = drive(q, 90, () => 24 + noise() * 8);
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(q.step, STEPS);
  const at = (n) => settingsFor('high', n);
  assert.ok(at(1).flakes < at(0).flakes && at(1).shadow === at(0).shadow);
  assert.ok(at(2).shadow < at(1).shadow && at(2).dof === at(1).dof);
  assert.ok(at(3).dof < at(2).dof && at(4).dof === 0 && at(4).scale === 1);
  assert.ok(at(5).scale < 1 && at(6).scale < at(5).scale);
});
test('it finds the first step that holds sixty and stays there', () => {
  const first = [1, 2, 3, 4, 5, 6].find((n) => 19 * load(settingsFor('medium', n), 'medium') < 1000 / 60);
  const q = make('medium');
  drive(q, 20, device(19));
  assert.ok(q.step >= first && q.step <= first + 1, `step ${q.step}, not ${first}`);
  assert.ok(device(19)(q, 0) < 18);
  drive(q, 900, device(19));
  assert.equal(q.step, first);
});
test('from trouble to sixty within ten seconds', () => {
  const q = make('medium');
  let t = 0,
    last = 0;
  const d = device(21);
  while (t < 30000) {
    const ms = d(q, t);
    q.sample(ms);
    t += ms;
    if (ms > 20) last = t;
  }
  assert.ok(last < 10000, `${last}`);
});

test('one bad frame, a tab in the background and a few hiccups change nothing', () => {
  const q = make('high'),
    d = device(12);
  assert.deepEqual(
    drive(q, 240, (Q, t, i) => (i === 900 ? 180 : i === 2000 ? 95000 : i % 400 < 3 ? 60 : d(Q, t))),
    [0],
  );
});
test('frames of a third of a second count as slow, not as an absent tab', () => {
  const q = make('high');
  drive(q, 30, () => 330);
  assert.ok(q.step >= 4, `${q.step}`);
});
test('the build phase before the visitor enters is not judged', () => {
  const b = bus(),
    q = new Quality(b, { tier: 'medium', pinned: false });
  drive(q, 20, () => 40);
  assert.equal(q.step, 0);
  b.emit('entered');
  drive(q, 20, (Q) => (Q.resting > 0 ? 16.7 : 40));
  assert.ok(q.step > 0);
});

test('a phone that heats up steps down once and never swings', () => {
  const q = make('medium'),
    seen = drive(q, 3600, device(14, { heat: (t) => 1 + 0.45 * Math.min(1, t / 600000) }));
  assert.ok(q.step > 0);
  const turns = seen.filter((s, i) => i > 0 && s < seen[i - 1]).length;
  assert.ok(turns <= 4, `climbed ${turns} times in an hour: ${seen}`);
  assert.ok(seen.length <= 14, `${seen}`);
});
test('it climbs back one step at a time when there is room again', () => {
  const q = make('medium'),
    d = device(12);
  drive(q, 14, () => 24 + noise() * 6);
  const low = q.step;
  assert.ok(low >= 2 && low < STEPS, `${low}`);
  const seen = drive(q, 600, d);
  assert.equal(q.step, 0);
  assert.equal(seen.length, low + 1);
});
test('on the edge between two steps it settles', () => {
  const q = make('medium'),
    seen = drive(q, 7200, device(17.6)); // the first step is just enough, the untouched tier just too much
  assert.ok(seen.length <= 14, `${seen.length} changes in two hours: ${seen}`);
  const tail = drive(q, 3600, device(17.6));
  assert.ok(tail.length <= 3, `${tail}`);
});

test('where the whole ladder leaves fewer than thirty frames a second it goes on in the tier below, and nowhere else', () => {
  const weak = { high: 95, medium: 60, low: 34 }, // what a frame costs in each tier before anything is taken away
    q = make('high'),
    d = (Q, t, i) => (Q.resting > 0 ? 16.7 : device(weak[Q.tier])(Q, t, i));
  drive(q, 60, d);
  assert.equal(q.tier, 'low');
  assert.ok(d(q, 0) < 34, `${d(q, 0)}`);
  const slow = make('high');
  drive(slow, 90, (Q) => (Q.resting > 0 ? 16.7 : 26 + noise() * 3));
  assert.equal(`${slow.tier} ${slow.step}`, `high ${STEPS}`, 'thirty-odd frames are no reason');
  const drawn = make('medium');
  drawn.limit = 2; // a processor does the drawing
  drive(drawn, 60, (Q) => (Q.resting > 0 ? 16.7 : 110 + noise() * 20));
  assert.equal(`${drawn.tier} ${drawn.step}`, 'medium 2');
});
test('the next visit begins where this one came to rest, one step higher', () => {
  const kept = new Map(),
    shelf = () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }),
    visit = (tier, o) => {
      const b = bus(),
        q = new Quality(b, { tier, pinned: false, ...o });
      remember(q, shelf);
      b.emit('entered');
      return q;
    };
  const first = visit('medium');
  drive(first, 60, device(19));
  assert.ok(first.step > 1);
  const second = visit('medium');
  assert.equal(second.step, first.step - 1);
  assert.deepEqual(second.s, settingsFor('medium', first.step - 1));
  assert.equal(visit('high', { pinned: true }).step, 0, 'a pinned tier is not touched');
  drive(second, 900, device(12));
  assert.equal(second.step, 0);
  assert.equal(kept.size, 0, 'a device that has recovered is not held back');
  drive(visit('high'), 60, () => 400);
  assert.equal(visit('high').tier, 'low');
  const chosen = visit('high');
  chosen.set('high');
  assert.equal(kept.size, 0, 'who chooses by hand starts afresh');
  const blocked = new Quality(bus(), { tier: 'high', pinned: false });
  remember(blocked, () => {
    throw new Error('storage is blocked');
  });
  assert.equal(blocked.step, 0);
  blocked.apply(1, 'slow');
});

test('a graphics chip known to be small begins with less to draw; all others are left alone', () => {
  const start = (tier, name, o) => {
      const q = new Quality(bus(), { tier, pinned: false, ...o });
      q.know(name);
      return q;
    },
    d3d = (name) => `ANGLE (Maker, ${name} Direct3D11 vs_5_0 ps_5_0, D3D11)`,
    metal = (name) => `ANGLE (Apple, ANGLE Metal Renderer: ${name}, Unspecified Version)`;
  for (const [name, tier, most] of [
    [metal('Apple M2'), 'high', 3.2e6],
    [metal('Apple M4'), 'high', 3.2e6],
    ['Apple M1, or similar', 'high', 3.2e6],
    [metal('Apple M1 Pro'), 'high'],
    [metal('Apple M3 Max'), 'high'],
    ['Apple GPU', 'high', 3.6e6],
    [d3d('Intel(R) UHD Graphics 620 (0x00005917)'), 'low'],
    [d3d('Intel(R) Iris(R) Xe Graphics (0x00009A49)'), 'medium'],
    ['Mesa Intel(R) Graphics (ADL GT2)', 'medium'],
    [d3d('Intel(R) Arc(TM) A770 Graphics (0x000056A0)'), 'high'],
    [d3d('AMD Radeon(TM) Graphics (0x00001638)'), 'medium'],
    [d3d('AMD Radeon(TM) 780M Graphics (0x000015BF)'), 'medium'],
    [d3d('AMD Radeon RX 6700 XT (0x000073DF)'), 'high'],
    [d3d('NVIDIA GeForce MX450 (0x00001F97)'), 'medium'],
    [d3d('NVIDIA GeForce RTX 3060 (0x00002503)'), 'high'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'medium'],
  ]) {
    const q = start('high', name);
    assert.equal(q.tier, tier, name);
    assert.equal(q.s.flakes, TIERS[tier].flakes, name);
    assert.equal(q.chip.pixels, most, name);
  }
  for (const [name, tier] of [
    ['Apple GPU', 'medium'],
    ['Adreno (TM) 750', 'medium'],
    ['Adreno (TM) 830', 'medium'],
    ['Adreno (TM) 650', 'medium'],
    ['Adreno (TM) 619', 'low'],
    ['Mali-G57 MC2', 'low'],
    ['Mali-G76', 'low'],
    ['Mali-G78', 'medium'],
    ['Mali-G610 MC6', 'medium'],
    ['Mali-G715', 'medium'],
    ['Immortalis-G925', 'medium'],
    ['PowerVR Rogue GE8320', 'low'],
    ['PowerVR D-Series DXT-48-1536', 'medium'],
    ['', 'medium'],
  ])
    assert.equal(start('medium', name).tier, tier, name);
  assert.equal(start('high', 'Intel(R) UHD Graphics 620', { pinned: true }).tier, 'high', 'a pinned tier is not touched');
  assert.equal(start('low', metal('Apple M2')).tier, 'low', 'nobody begins higher for it');
  const was = globalThis.devicePixelRatio;
  globalThis.devicePixelRatio = 2;
  try {
    const q = start('high', metal('Apple M2')),
      area = 1440 * 900;
    assert.ok(Math.abs(q.dprFor(area) ** 2 * area - 3.2e6) < 1e3);
    q.pinned = true;
    assert.ok(Math.abs(q.dprFor(area) ** 2 * area - 4.6e6) < 1e3, 'who chooses the tier gets all of it');
  } finally {
    globalThis.devicePixelRatio = was;
  }
});

test('battery saver holds the browser at thirty: nothing is taken away in vain', () => {
  const q = make('high');
  drive(q, 60, (Q) => 33.3 + (noise() - 0.5) * 0.4);
  assert.ok(q.capped > 30);
  assert.ok(q.step <= 1, `${q.step}`);
  drive(q, 240, (Q) => 33.3 + (noise() - 0.5) * 0.4);
  assert.equal(q.step, 0);
  drive(q, 60, () => 16.7);
  assert.equal(q.capped, 0);
  assert.equal(q.step, 0);
});
test('a device that really needs 33 ms is not mistaken for that', () => {
  const q = make('medium');
  drive(q, 60, (Q) => (Q.resting > 0 ? 16.7 : 33.3 + (noise() - 0.5) * 0.4));
  assert.equal(q.capped, 0);
  assert.equal(q.step, STEPS);
});

test('a pinned tier and a deliberate pause are respected', () => {
  const p = make('high', { pinned: true });
  assert.deepEqual(
    drive(p, 60, () => 60),
    [0],
  );
  const q = make('high');
  q.paused = true;
  assert.deepEqual(
    drive(q, 60, () => 100),
    [0],
  );
});
test('settings keep their identity, and a chosen tier starts fresh', () => {
  const q = make('medium'),
    s = q.s;
  drive(q, 20, () => 30);
  assert.equal(q.s, s);
  q.set('low');
  assert.equal(q.s, s);
  assert.equal(q.step, 0);
  assert.equal(s.flakes, TIERS.low.flakes);
  assert.equal(s.scale, 1);
  const n = q.bus.heard.filter(([k]) => k === 'quality');
  assert.deepEqual(Object.keys(n.at(-1)[1]).sort(), ['settings', 'step', 'tier', 'why']);
});

test('a very large screen gets fewer pixels, not three times the work', () => {
  const q = new Quality(bus(), { tier: 'high' }),
    was = globalThis.devicePixelRatio;
  globalThis.devicePixelRatio = 2;
  try {
    assert.equal(q.dprFor(390 * 844), 2, 'a phone keeps two');
    const area = 2560 * 1440,
      r = q.dprFor(area);
    assert.ok(r < 1.2 && Math.abs(r * r * area - 4.6e6) < 1e3, `a 5K screen: ${r}`);
    for (const tier of Object.keys(TIERS)) {
      q.set(tier);
      for (const [w, h] of [
        [390, 844],
        [1440, 900],
        [3840, 2160],
      ])
        assert.ok(q.dprFor(w * h) ** 2 * w * h <= 4.6e6 + 1);
    }
  } finally {
    globalThis.devicePixelRatio = was;
  }
});
