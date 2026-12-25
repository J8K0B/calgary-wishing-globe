import { Mesh, DataTexture, RGBAFormat, HalfFloatType, DataUtils, LinearFilter } from 'three';
import { extend } from '../../core/services.js';
import { nextFrame } from '../../core/context.js';
import { angleDelta } from '../../core/random.js';
import { roomUniforms } from './roomlight.js';
import { look, updateLook, fitLook, traceCaustic } from './base/shade.js';
import { buildBase } from './base/profile.js';
import { lacquerMaterial } from './base/lacquer.js';
import { paintMakie, SHEEP } from './base/makie.js';
import { thingsMaterial } from './base/things.js';
import { buildBrass, PLATE, KEY_AT } from './base/brass.js';
import { buildUnder, BOARD } from './base/under.js';
import { buildDesk } from './base/desk.js';
import { buildObjects } from './base/objects.js';
import { buildEyes } from './base/eyes.js';

// The precious object itself: lacquer base, plaque, key and maker's mark hang in ctx.room and never move;
// desk, objects and the wall behind hang in ctx.roomFrame, which the camera rig turns.
//
//   base/shade.js     light in the room, shared by every material here; the caustic of the globe
//   base/profile.js   the turned shape             base/lacquer.js  urushi, waves, gold, the walking sheep
//   base/makie.js     pictures for the lacquer     base/things.js   brass, wood, felt, paper, glaze
//   base/brass.js     plaque and key               base/under.js    what is underneath
//   base/eyes.js      the globe wakes              base/desk.js, objects.js  the table and what lies on it
export default {
  id: 'base',
  order: 6,
  room: true,
  async init(ctx) {
    if (import.meta.env?.DEV && ctx.flags?.params?.get('next')) return (await import('./base.next.js')).default.init(ctx);
    const { bus, rig, room } = ctx;
    room.background = null;
    const lacquer = lacquerMaterial(ctx),
      metal = thingsMaterial(ctx, { name: 'brass' }),
      below = thingsMaterial(ctx, { name: 'under' }),
      placed = thingsMaterial(ctx, { name: 'desk-things', placed: true });
    const base = new Mesh(buildBase(), lacquer.mat);
    base.name = 'base';
    base.frustumCulled = false;
    room.add(base);
    const brass = buildBrass(ctx, metal),
      under = buildUnder(ctx, below),
      desk = buildDesk(ctx),
      objects = buildObjects(ctx, placed),
      eyes = buildEyes(ctx, lacquer, () => ctx.discover('tsukumogami'));

    const fit = () => {
      fitLook(ctx.engine.cssW, ctx.engine.cssH);
      objects.fit(ctx.engine.cssW / ctx.engine.cssH);
    };
    fit();
    const tier = () => {
      look.uFine.value = ctx.quality.tier === 'low' ? 0 : 1;
    };
    tier();
    // A name may need letters the page has not loaded yet: write at once, then again when the right ones are here.
    const FACES = ['600 48px "Zilla Slab"', '400 48px "Zilla Slab"', '400 48px "Sancreek"'],
      fonts = document.fonts;
    let wrote = null;
    const sign = () => {
      const n = ctx.owner?.firstName;
      if (!n) return;
      brass.name(n);
      if (wrote !== n) under.paint((wrote = n));
      Promise.all(FACES.map((f) => fonts.load(f, `${n}’s Fuji Wishing Globe 2027 ¥·Made for by hand 富士の願い玉令和九年未山様`))).then(
        (got) => {
          if (ctx.owner?.firstName === n && got.some((l) => l.length)) {
            brass.repaint();
            under.paint(n);
          }
        },
        () => {},
      );
    };
    const off = [bus.on('resize', fit), bus.on('quality', tier), bus.on('owner', sign), bus.on('ready', sign)];
    sign();

    // Slow work, in slices, while the glass is still frosted.
    traceCaustic(nextFrame)
      .then(({ data, w, h }) => {
        const half = new Uint16Array(data.length);
        for (let i = 0; i < data.length; i++) half[i] = DataUtils.toHalfFloat(data[i]);
        const t = new DataTexture(half, w, h, RGBAFormat, HalfFloatType);
        t.minFilter = t.magFilter = LinearFilter;
        t.needsUpdate = true;
        look.tCaustic.value.dispose();
        look.tCaustic.value = t;
        return paintMakie(nextFrame);
      })
      .then((t) => lacquer.art(t));

    // ---- what it can do
    extend(ctx.base, {
      wake: () => eyes.wake(),
      wind: () => brass.wind(),
      // the music box runs
      get playing() {
        return brass.playing;
      },
      // the globe has its eyes open
      get awake() {
        return eyes.awake;
      },
      lacquer(name) {
        lacquer.coat(name);
      },
      giant(amount) {
        roomUniforms.uGiant.value = amount;
      },
      seal: { at: [0, BOARD, 0], normal: [0, -1, 0] },
      plaque: { at: [0, PLATE.y, 10.3], normal: [0, 0, 1] },
      key: { at: [0, KEY_AT[1], KEY_AT[2] - 0.7], normal: [0, 0, -1] },
    });
    const outside = () => !ctx.view.inside,
      wide = () => ctx.engine.cssW > ctx.engine.cssH;
    const touches = [
      ctx.touch.add({
        id: 'plaque',
        name: 'Name plate',
        jp: '銘板',
        reading: 'meiban',
        meaning: 'Says whose globe this is.',
        at: [...ctx.base.plaque.at],
        r: 1.0,
        order: 2,
        enabled: outside,
        focus: { dist: 9, az: 0, el: 0.1 },
        act() {
          brass.glint();
          ctx.audio.play('musicbox.note', { at: ctx.base.plaque.at });
          const o = ctx.owner;
          if (o?.since)
            ctx.say(
              `${o.firstName}’s since ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(o.since))}.`,
              { who: 'plaque', kind: 'note' },
            );
        },
      }),
      ctx.touch.add({
        id: 'key',
        name: 'Wind-up key',
        jp: 'ねじ',
        reading: 'neji',
        meaning: 'Three turns, and the sheep in the lacquer go for a walk.',
        at: [...ctx.base.key.at],
        r: 0.95,
        order: 3,
        enabled: outside,
        focus: { dist: 9, az: Math.PI - 0.62, el: 0.24 },
        act() {
          brass.wind();
        },
      }),
      ctx.touch.add({
        id: 'seal',
        name: 'Paper label',
        jp: '銘',
        reading: 'mei',
        meaning: 'The maker’s mark.',
        at: [...ctx.base.seal.at],
        r: 1.5,
        hidden: true,
        order: 99,
        enabled: () => outside() && rig.state.el < -0.3,
        focus: { dist: 6.2, el: -1.15 }, // near enough to read the small print on a phone
        act() {
          ctx.audio.play('paper', { at: ctx.base.seal.at });
        },
      }),
    ];
    const lamb = lacquer.flock.map(({ i }) =>
      ctx.touch.add({
        id: `makie-sheep-${i}`,
        name: 'Sheep in the lacquer',
        jp: '蒔絵',
        reading: 'maki-e',
        meaning: `Eggshell and gold: ${SHEEP[i].is}.`,
        at: [0, 0, 0],
        r: 0.4,
        hidden: true,
        order: 98,
        enabled: () => outside() && lacquer.uniforms.uArt.value > 0,
        focus: { dist: 4 },
        act() {
          lacquer.hop(i, ctx.calm ? 0.3 : 1);
          ctx.audio.play('sheep.low', { at: touches[0].at, gain: 0.5, rate: 1.3 });
        },
      }),
    );

    // ---- two secrets
    let seen = 0,
      owed = false,
      look_ = 0,
      told = false,
      playing = false;
    const front = () => outside() && Math.abs(angleDelta(0, rig.state.az)) < 0.95 && rig.state.el > -0.12 && rig.state.el < 0.85;
    const wake = () => {
      owed = told = false;
      ctx.memory.set('woken', Math.floor(ctx.shaker.total / 100));
      return eyes.wake();
    };
    ctx.eggs.define('tsukumogami', async () => {
      await rig.flyTo({ at: [0, -4.9, 8], dist: wide() ? 17 : 27, az: 0, el: 0.12, seconds: 2 });
      await wake();
    });
    ctx.eggs.define('makers-mark', () => rig.flyTo({ at: ctx.base.seal.at, dist: 6.2, az: rig.state.az, el: -1.15, seconds: 2.8 }));

    if (import.meta.env?.DEV) ctx.base.dev = { lacquer, brass, eyes, look, under };
    return {
      update(dt, t) {
        updateLook(ctx, t);
        lacquer.update(dt);
        brass.update(dt);
        eyes.update(dt);
        if (brass.playing !== playing) {
          playing = brass.playing;
          lacquer.dance(playing);
        }
        for (const o of lamb) lacquer.where(Number(o.id.at(-1)), o.at);
        const s = rig.state;
        under.turn.visible = s.el < 0.02;
        objects.mesh.visible = s.el > -1.1;
        brass.key.visible = Math.cos(s.az) < 0.32 || Math.abs(s.el) > 1.15;
        if (s.el > -0.2) under.turn.rotation.y = s.az; // while nobody looks, the label turns to be read; the key is drawn only where the base does not hide it
        seen = s.el < -0.35 && outside() ? seen + dt : 0;
        if (seen > 1 && seen - dt <= 1) ctx.discover('makers-mark');
        if ((look_ -= dt) > 0 || !ctx.entered) return;
        look_ = 0.4;
        if (!owed) owed = ctx.shaker.total >= 100 && ctx.memory.get('woken', 0) < Math.floor(ctx.shaker.total / 100);
        if (!owed || eyes.awake || ctx.shaker.energy > 0.2 || rig.busy) return;
        if (front()) wake();
        else if (!told) {
          told = true;
          ctx.say('The base creaks. Someone has counted to a hundred.', { who: 'narrator' });
          ctx.audio.play('creak', { at: ctx.base.plaque.at, gain: 0.5 });
        }
      },
      dispose() {
        off.forEach((f) => f());
        for (const o of [...touches, ...lamb]) ctx.touch.remove(o);
        base.geometry.dispose();
        base.removeFromParent();
        for (const p of [lacquer, metal, below, placed, brass, under, desk, objects, eyes, look.tCaustic.value]) p.dispose();
      },
    };
  },
};
