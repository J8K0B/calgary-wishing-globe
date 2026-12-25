// The frame (uses.system.js) and its rooms as they are, with a clock of our own and stand-ins for the services: hundreds of wishes at any moment, on fast and slow
// machines, and after every picture the rules of the house are checked. It needs no browser, and finds the rare orders of wishes that nobody tries by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as module from 'node:module';
import { Group, PerspectiveCamera } from 'three';
import { USES } from '../../../../../shared/uses.js';

const IDS = ['hockey', ...USES.map((u) => u.id)],
  DESK = [0, 1, 9],
  SEATS = [0.2, -2.8, 0.1];
let seed = 1988;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  any = (list) => list[Math.floor(random() * list.length)];

// ---- time
let now = 0,
  serial = 0,
  next = [];
const timers = new Map(),
  soon = setImmediate,
  settle = () => new Promise((r) => soon(() => soon(r))); // whatever the promises have to say to each other

// ---- thirteen small sets, each of which takes a while to load
let stumbles = null;
const small = (id) => ({
  id,
  page: true,
  crowd: 0.5,
  rise: random() < 0.3,
  board: [id],
  sound: [[`${id}:a`, 0.5], [`${id}:b`, 0.25]], // prettier-ignore
  static: (k) => k.box(0.1, 0.1, 0.1),
  setup(ctx, h) {
    h.touch({ id: `touch:${id}`, at: [0, 0, 0], r: 0.1 });
    ctx.vapour.plume({ at: [0, 0, 0] });
    const live = {
      inside: 0,
      enter: () => live.inside++,
      leave: () => live.inside--,
      update() {
        if (stumbles === id) throw new Error('a deliberate stumble');
      },
    };
    return live;
  },
});

/** The Dome with everything the frame asks of it, and nothing more. */
async function hall({ calm = false, phone = false } = {}) {
  globalThis.matchMedia = () => ({ matches: phone });
  const { default: system } = await import('../../uses.system.js');
  const sounding = new Set(),
    listeners = new Map(),
    camera = new PerspectiveCamera(40, 1.5),
    loop = (name, o) => {
      const it = { name, gain: o.gain, set: (p) => Object.assign(it, p), stop: () => sounding.delete(it) };
      sounding.add(it);
      return it;
    },
    bus = {
      on(name, f) {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name).add(f);
        return () => listeners.get(name).delete(f);
      },
      emit(name, d) {
        for (const f of [...(listeners.get(name) ?? [])]) f(d);
      },
    },
    touch = {
      list: [],
      add(t) {
        const o = Object.defineProperties({ enabled: () => true, r: 0.3 }, Object.getOwnPropertyDescriptors(t));
        touch.list.push(o);
        return o;
      },
      remove(o) {
        touch.list.splice(touch.list.indexOf(o), 1);
      },
    };
  let to = 0,
    speed = 1,
    waiting = [],
    stays = null, // the board
    brief = null;
  const dome = {
    floor: [0, -3.55, -0.6],
    home: 'hockey',
    use: null,
    clearness: 0,
    crowd: { fill() {} },
    house() {},
    lift() {},
    board(lines, seconds) {
      brief = lines && seconds !== Infinity ? lines.join() : null;
      if (!lines || seconds === Infinity) stays = lines?.join() ?? null;
    },
    clear(amount, seconds = 2.5) {
      [to, speed] = [amount, 1 / seconds];
      for (const done of waiting.splice(0)) done();
      return new Promise((done) => (dome.clearness === amount ? done() : waiting.push(done)));
    },
  };
  const ctx = {
    calm,
    bus,
    dome,
    camera,
    touch,
    u: { uInk: { value: null }, uTime: { value: 0 } },
    ink: { fontsReady: true },
    scene: new Group(),
    systems: { dome: {} },
    ui: { panel: null },
    ceremony: { busy: false, id: null },
    engine: { stats: { triangles: 0 }, hold: false, lost: false },
    quality: { s: { lodBias: 1, triangles: 1e9 } },
    audio: { play() {}, loop },
    vapour: { plume: (o) => loop('steam', o) },
    lights: {},
    eggs: { define() {} },
    discover() {},
  };
  camera.position.set(...DESK);
  let frame = null;
  const out = {
    ctx,
    dome,
    sounding,
    says: () => brief ?? stays,
    get frame() {
      return frame;
    },
    /** One picture. */
    async step(dt) {
      now += dt * 1000;
      const d = to - dome.clearness,
        most = dt * speed;
      dome.clearness = Math.abs(d) <= most ? to : dome.clearness + Math.sign(d) * most;
      if (dome.clearness === to) for (const done of waiting.splice(0)) done();
      for (const [i, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now && timers.delete(i)) t.f();
      for (const f of next.splice(0)) f(now);
      await settle();
      if (!frame) return;
      frame.update(dt, now / 1000);
      frame.prepass();
      await settle();
      out.check();
    },
    /** What is true in every single picture. */
    check() {
      const { rings, rooms, seen } = frame,
        [top, ...below] = rings;
      assert.ok(top, 'there is nothing on the floor');
      assert.ok(rings.length <= 3 && new Set(rings).size === rings.length, 'more rings than there is room for');
      if (top.dir > 0) {
        assert.ok(top.heard, `${top.id} stands, but silent and without its lamps`);
        assert.equal(dome.use, top.id);
        if (!ctx.ceremony.busy) assert.equal(stays, top.id, 'the board speaks of something else');
        for (const r of below) assert.ok(!r.heard, `${r.id} is covered and still heard`);
      }
      for (const r of rings) {
        assert.ok(r.stood && r.active && !r.gone, `${r.id} stands, and is not ready or has been thrown away`);
        assert.equal(r.live.inside, r.heard ? 1 : 0, `${r.id} was entered and left in the wrong order`);
        const loops = [...r.keep.loops, ...r.keep.steam].filter((l) => l.live).length;
        assert.equal(loops, seen && r.heard ? 3 : 0, `${r.id}: ${loops} loops, seen ${seen}, heard ${r.heard}`);
        assert.equal(r.h.group.visible, seen, `${r.id} is drawn for nobody, or not for somebody`);
      }
      for (const r of rooms.values())
        if (!rings.includes(r)) assert.ok(!r.heard && !r.active && !r.on && !r.h?.group.visible, `${r.id} is away and thinks it stands`);
      const touchables = [...rooms.values()].reduce((n, r) => n + r.keep.touch.length, 1); // and the board
      assert.equal(touch.list.length, touchables, 'touchables of somebody who is gone');
    },
  };
  system.init(ctx).then((s) => (frame = s));
  for (let i = 0; i < 100 && !frame; i++) await out.step(1 / 30);
  assert.ok(frame, 'the frame does not get up');
  frame.forge.alone = false; // from now on building takes its time
  return out;
}

/** One visitor who cannot decide. After each of his moods it gets quiet, and what he wished for last has to stand. */
async function visit(how, moods) {
  const w = await hall(how),
    { ctx, dome } = w,
    diary = [],
    note = (what) =>
      diary.push(`${(now / 1000).toFixed(2)} ${what} [${w.frame.rings.map((r) => `${r.id}${r.dir < 0 ? '<' : ''} ${r.way.toFixed(1)}`)}]`);
  let unanswered = 0,
    last = 'home',
    roof = 0;
  try {
    for (let mood = 0; mood < moods; mood++) {
      const fps = any([60, 30, 12, 4]);
      diary.length = 0;
      for (let i = Math.ceil(random() * 9); i > 0; i--) {
        const x = random(),
          id = x < 0.25 ? w.frame.rings[0].id : x < 0.4 ? (w.frame.rings[1]?.id ?? any(IDS)) : any(IDS),
          y = random();
        if (y < 0.78) {
          note(`show ${id}`);
          [last, roof] = [id, 1];
          unanswered++;
          dome.show(id, { seconds: Infinity, quick: random() < 0.7 }).then(() => unanswered--);
        } else if (y < 0.91) {
          const close = random() < 0.7;
          note(`rest ${close}`);
          [last, roof] = ['home', close ? 0 : null];
          dome.rest({ close });
        } else {
          note(`home ${id}`);
          dome.setHome(id); // moves something only while nothing is being shown
        }
        if (random() < 0.08) Object.assign(ctx.ceremony, { busy: true, id: 'changeover' });
        if (random() < 0.1) camera(any([DESK, SEATS]));
        for (let n = Math.floor(random() * random() * 3 * fps); n >= 0; n--) await w.step(1 / fps);
      }
      if (ctx.ceremony.busy) {
        ctx.ceremony.busy = false;
        dome.board(null);
        ctx.bus.emit('changeover:done');
      }
      note('quiet');
      for (let n = 0; n < 7 * fps; n++) await w.step(1 / fps);
      const id = last === 'home' ? dome.home : last,
        { rings, seen } = w.frame;
      assert.deepEqual([rings.map((r) => r.id).join(), dome.use, w.says()], [id, id, id]);
      assert.equal(unanswered, 0, 'a wish without an answer');
      if (roof != null) assert.equal(dome.clearness, roof);
      assert.equal(w.sounding.size, seen ? 3 : 0);
      for (const it of w.sounding) if (it.gain != null) assert.equal(it.gain, it.name.endsWith(':a') ? 0.5 : 0.25);
    }
    // what nobody has seen for long goes
    for (let n = 0; n < 40; n++) await w.step(0.5);
    assert.ok(w.frame.rooms.size <= (how.phone ? 5 : 9), `${w.frame.rooms.size} rooms`);
  } catch (e) {
    e.message += `\n${diary.join('\n')}`;
    throw e;
  }
  return w;

  function camera(at) {
    ctx.camera.position.set(...at);
  }
}

test('the frame', { skip: !module.registerHooks && 'needs a newer Node' }, async (t) => {
  // what vite does for uses.system.js
  globalThis.SETS = Object.fromEntries(
    IDS.map((id) => [`./uses/${id}.js`, () => new Promise((r) => setTimeout(() => r({ default: small(id) }), 20 + 400 * random()))]),
  );
  module.registerHooks({
    load(url, context, follow) {
      const m = follow(url, context);
      return url.endsWith('/uses.system.js')
        ? { ...m, source: String(m.source).replace("import.meta.glob('./uses/*.js')", 'globalThis.SETS') }
        : m;
    },
  });
  const errors = [];
  Object.assign(globalThis, {
    document: { hidden: false },
    setTimeout: (f, ms = 0) => (timers.set(++serial, { at: now + ms, f }), serial),
    requestAnimationFrame: (f) => next.push(f),
  });
  Object.defineProperty(performance, 'now', { value: () => now });
  console.error = (...a) => errors.push(a.join(' '));

  await t.test('on a computer', () => visit({}, 40));
  await t.test('on a phone, which keeps fewer sets', () => visit({ phone: true }, 40));
  await t.test('in calm mode', () => visit({ calm: true }, 40));
  await t.test('a set that stumbles harms nobody else', async () => {
    const w = await hall();
    assert.deepEqual(errors, []);
    stumbles = 'songs';
    w.dome.show('songs', { seconds: Infinity });
    for (let n = 0; n < 200; n++) await w.step(1 / 30);
    assert.equal(errors.length, 1, 'said once, and not in every picture');
    w.dome.show('music', { seconds: Infinity });
    for (let n = 0; n < 200; n++) await w.step(1 / 30);
    assert.equal(w.dome.use, 'music');
  });
});
