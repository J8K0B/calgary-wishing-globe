import { DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, RGBAFormat } from 'three';
import { extend } from '../../core/services.js';
import { nextFrame } from '../../core/context.js';
import { angleDelta } from '../../core/random.js';
import { BUCKLE, buildBuckle, buildEngraving } from './base/buckle.js';
import { buildBull, wakingBull } from './base/bull.js';
import { buildDesk } from './base/desk.js';
import { buildGifts, gifts } from './base/gifts.js';
import { KEY_AT, TUNE, buildKey, concho } from './base/key.js';
import { leatherMaterial } from './base/leather.js';
import { buildObjects } from './base/objects.js';
import { buildPrint } from './base/print.js';
import { RoomKit } from './base/roomkit.js';
import { fitLook, look, traceCaustic, updateLook } from './base/shade.js';
import { buildBase } from './base/shape.js';
import { madeOf, stuffMaterial } from './base/stuff.js';
import { SCENES, toolingTextures } from './base/tooling.js';
import { BOARD, COIN, LABEL, buildUnder, reading } from './base/under.js';

// The object itself: base, buckle, key and what is written underneath hang in ctx.room and never move;
// desk, the things on it and the wall behind hang in ctx.roomFrame, which the camera rig turns.
//
//   base/shade.js     light in the room, shared by every material here; the caustic of the globe
//   base/shape.js     the turned outline             base/leather.js  walnut, brass collar, rope, and the belt of saddle leather
//   base/tooling.js   what is carved into the belt   base/stuff.js    silver, brass, enamel, rope, rubber, paper, felt, for everything small
//   base/buckle.js    the trophy buckle              base/bull.js     its bull, and how he wakes
//   base/key.js       the music box                  base/gifts.js    what days in a row bring
//   base/under.js     what is underneath             base/print.js    everything printed or written
//   base/desk.js, objects.js  the desk and what lies on it
const CARVED = {
  dome: ['The Dome in the leather', 'The roof, the ramps and the stands, carved with a swivel knife.'],
  horses: ['Horses in the leather', 'Two of them, running the way the belt turns.'],
  bears: ['Bears in the leather', 'Hidy and Howdy. She has the bow.'],
  wheel: ['The wheel in the leather', 'The Ferris wheel on the Stampede grounds.'],
  mountains: ['Mountains in the leather', 'The Rockies. They are over there, to the west.'],
  hat: ['A hat in the leather', 'White felt. Calgary has handed these to visitors since about 1950.'],
  river: ['The river in the leather', 'The Bow, with a brown trout. Its family came off a broken-down truck in 1925.'],
};
/** Lists of gifts come as ids, as { id }, or as keys. */
const ids = (x) => (x == null || x === true ? [] : Array.isArray(x) ? x : typeof x === 'object' ? ('id' in x ? [x] : Object.keys(x).filter((k) => x[k])) : [x]).map((g) => String(g?.id ?? g)); // prettier-ignore
const GIFTS = { pin: /pin/i, buckle: /buckle/i, ticket: /ticket|stub/i };
/** How many typefaces have arrived so far. */
const faces = () => {
  let n = 0;
  for (const f of document.fonts) n += f.status === 'loaded';
  return n;
};

export default {
  id: 'base',
  order: 6,
  room: true,
  async init(ctx) {
    const { bus, engine, rig, room } = ctx;
    room.background = null;
    let inked = faces(); // so many typefaces there were when the whole sheet was last printed
    const print = buildPrint(),
      leather = leatherMaterial(ctx),
      metal = stuffMaterial(ctx, { name: 'buckle', moving: true }),
      below = stuffMaterial(ctx, { name: 'under' }),
      placed = stuffMaterial(ctx, { name: 'desk-things', placed: true });
    const base = new Mesh(buildBase(), leather.mat);
    base.name = 'base';
    base.frustumCulled = false;
    room.add(base);
    const text = buildEngraving(ctx),
      desk = buildDesk(ctx),
      objects = buildObjects(ctx, placed),
      under = buildUnder(ctx, below);
    await nextFrame();
    const k = new RoomKit({ detail: 2, name: 'buckle' });
    buildBuckle(k);
    concho(k);
    buildGifts(k);
    await nextFrame();
    buildBull(k);
    const buckle = new Mesh(k.build(), metal);
    buckle.name = 'buckle';
    buckle.frustumCulled = false;
    madeOf(metal, buckle);
    room.add(buckle);
    const key = buildKey(ctx, metal),
      bull = wakingBull(ctx, () => ctx.discover('bull-on-the-buckle')),
      given = gifts(ctx);

    const fit = () => {
      fitLook(ctx.engine.cssW, ctx.engine.cssH);
      objects.fit(ctx.engine.cssW / ctx.engine.cssH);
    };
    fit();
    const tier = () => {
      look.uFine.value = ctx.quality.tier === 'low' ? 0 : 1;
    };
    tier();
    // Everything written or printed needs its typeface, and a name may need letters the page has not fetched yet: write at once, then again
    // when the right ones are here. Names and typefaces arrive in any order.
    const reprint = () => {
      if (gone || faces() === inked) return;
      inked = faces();
      print.paint();
    };
    const sign = () => {
      const o = ctx.owner,
        n = o?.firstName,
        had = faces();
      if (!n) return;
      text.name(n);
      print.sign(n, o.since ?? null);
      ctx.ink.loadGlyphs(`${n}’s Saddledome · 2027`).then(() => {
        reprint();
        if (!gone && ctx.owner?.firstName === n && faces() !== had) text.repaint();
      });
    };
    // What days in a row have brought (rites/rewards.system.js)
    const give = (list, fresh) => {
      const all = ids(list),
        now = ids(fresh);
      for (const [id, name] of Object.entries(GIFTS)) {
        const on = all.some((g) => name.test(g)) || now.some((g) => name.test(g));
        if (id === 'ticket') objects.ticket(on);
        else
          given.give(
            id === 'pin' ? 'pin' : 'small',
            on,
            now.some((g) => name.test(g)),
          );
      }
      bus.emit('touchables');
    };
    const off = [
      bus.on('resize', fit),
      bus.on('quality', tier),
      bus.on('owner', sign),
      bus.on('ready', sign),
      bus.on('rewards', (e) => give(e?.list ?? e, e?.fresh)),
    ];
    sign();
    ctx.ink.loadGlyphs('Seen from this desk: 2027').then(reprint); // what lies on the desk is there before anybody has said a name
    give(ctx.memory.get('rewards'));

    /** To the paper label, near enough to read it. */
    const toLabel = () => {
      const { up, dist, el } = reading(engine.cssW, engine.cssH, ctx.ui?.inset);
      return { at: under.where([LABEL[0], LABEL[1] + up], []), dist, el, az: under.turn.rotation.y };
    };
    let gone = false,
      done = false;
    // Slow work, in slices, while the glass is still frosted: first what one sees first.
    (async () => {
      const art = await toolingTextures(nextFrame);
      if (gone) return;
      leather.art(art);
      await text.chase(nextFrame);
      const { data, w, h } = await traceCaustic(nextFrame);
      if (gone) return;
      const half = new Uint16Array(data.length);
      for (let i = 0; i < data.length; i++) half[i] = DataUtils.toHalfFloat(data[i]);
      const t = new DataTexture(half, w, h, RGBAFormat, HalfFloatType);
      t.minFilter = t.magFilter = LinearFilter;
      t.needsUpdate = true;
      look.tCaustic.value.dispose();
      look.tCaustic.value = t;
      done = true;
    })();

    // ---- what it can do
    extend(ctx.base, {
      wake: () => bull.wake(),
      wind: () => key.wind(),
      // the music box runs
      get playing() {
        return key.playing;
      },
      // the bull has his eyes open
      get awake() {
        return bull.awake;
      },
      leather: (name) => leather.hide(name),
      gifts({ pin, buckle: b, ticket } = {}) {
        if (pin !== undefined) given.give('pin', !!pin, !!pin);
        if (b !== undefined) given.give('small', !!b, !!b);
        if (ticket !== undefined) objects.ticket(!!ticket);
        bus.emit('touchables');
      },
      seal: { at: [LABEL[0], BOARD, LABEL[1]], normal: [0, -1, 0] },
      plaque: { at: [0, BUCKLE.y, 10.8], normal: [0, 0, 1] },
      key: { at: [0, KEY_AT[1], KEY_AT[2] - 0.7], normal: [0, 0, -1] },
    });
    const outside = () => !ctx.view.inside,
      wide = () => ctx.engine.cssW > ctx.engine.cssH,
      down = () => outside() && rig.state.el < -0.3,
      since = (o) => new Intl.DateTimeFormat('en-CA', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(o.since));
    const touches = [
      ctx.touch.add({
        id: 'buckle',
        name: 'Trophy buckle',
        meaning: 'Says whose Dome this is. The bull on it is asleep.',
        at: [...ctx.base.plaque.at],
        r: 1.7,
        order: 2,
        enabled: outside,
        focus: { dist: 11, az: 0, el: 0.1 },
        act() {
          text.glint();
          bull.twitch();
          ctx.audio.play('musicbox.note', { at: ctx.base.plaque.at });
          const o = ctx.owner;
          if (o?.since) ctx.say(`${o.firstName}’s since ${since(o)}.`, { who: 'narrator', kind: 'note' });
        },
      }),
      ctx.touch.add({
        id: 'key',
        name: 'Wind-up key',
        meaning: 'Three turns. The music box plays, and the belt goes once round.',
        at: [...ctx.base.key.at],
        r: 0.95,
        order: 3,
        enabled: outside,
        focus: { dist: 9, az: Math.PI - 0.62, el: 0.24 },
        act() {
          key.wind();
        },
      }),
      ctx.touch.add({
        id: 'pin',
        name: 'Pin of the Dome',
        meaning: 'Enamel on brass. You got it for coming back.',
        at: given.at('pin'),
        r: 0.5,
        order: 5,
        enabled: () => outside() && given.has('pin'),
        focus: { dist: 5.5, az: 0.35, el: 0.08 },
        act() {
          ctx.audio.play('glass.tap', { at: given.at('pin'), rate: 1.5, gain: 0.5 });
        },
      }),
      ctx.touch.add({
        id: 'small-buckle',
        name: 'Small trophy buckle',
        meaning: 'With your initials. For ten days in a row.',
        at: given.at('small'),
        r: 0.5,
        order: 6,
        enabled: () => outside() && given.has('small'),
        focus: { dist: 5.5, az: -0.35, el: 0.08 },
        act() {
          text.glint();
          ctx.audio.play('musicbox.note', { at: given.at('small'), rate: 1.25 });
        },
      }),
      ctx.touch.add({
        id: 'seal',
        name: 'Paper label',
        meaning: 'Says who made it, and for whom.',
        at: [...ctx.base.seal.at],
        r: 1.6,
        hidden: true,
        order: 99,
        enabled: down,
        focus() {
          const { at, dist, el, az } = toLabel();
          return { aim: at, dist: dist * Math.sqrt(Math.min(1, engine.cssW / engine.cssH)), el, az }; // on a narrow screen the rig would step back: here it must not
        },
        act() {
          ctx.audio.play('paper', { at: ctx.base.seal.at });
        },
      }),
    ];
    const coin = ctx.touch.add({
      id: 'ride-token',
      name: 'A token for the wheel',
      meaning: 'Good for one ride. Somebody taped it here for later.',
      at: [COIN[0], BOARD, COIN[1]],
      r: 0.5,
      hidden: true,
      order: 100,
      enabled: down,
      focus: () => ({ dist: 4.5, el: -1.15, az: under.turn.rotation.y }),
      act() {
        ctx.audio.play('glass.tap', { at: coin.at, rate: 1.35, gain: 0.5 });
        ctx.say('Good for one ride. Best left where it is.', { who: 'narrator', kind: 'note' });
      },
    });
    touches.push(coin);
    // the seven pictures in the leather
    const touched = (s) => {
      leather.touch(s);
      ctx.audio.play('creak', { at: ctx.base.plaque.at, rate: 1.3, gain: 0.25 });
      ctx.say(CARVED[s.id][1], { who: 'narrator', kind: 'note' });
    };
    const carved = SCENES.map((s) => {
      const o = ctx.touch.add({
        id: `carved-${s.id}`,
        name: CARVED[s.id][0],
        meaning: CARVED[s.id][1],
        at: [0, 0, 0],
        r: 0.95,
        hidden: true,
        order: 98,
        enabled: () => outside() && leather.uniforms.uArt.value > 0,
        focus: { dist: 9.5, el: 0.08 },
        act: () => touched(s),
      });
      o.scene = s;
      return o;
    });
    // for those who come by keyboard: one entry in the list that leads from picture to picture
    let picture = 0;
    const belt = ctx.touch.add({
      id: 'belt',
      name: 'Tooled leather belt',
      meaning: 'Seven pictures go round the base. Every touch leads to the next one.',
      at: [0, 0, 0],
      r: 0.1,
      order: 4,
      enabled: () => outside() && leather.uniforms.uArt.value > 0,
      focus: { dist: 9.5, el: 0.08, az: 0 },
      act() {
        const o = carved[picture];
        picture = (picture + 1) % carved.length;
        rig.flyTo({ at: o.at, dist: wide() ? 9.5 : 13, az: Math.atan2(o.at[0], o.at[2]), el: 0.08, seconds: 1.8 });
        touched(o.scene);
      },
    });
    const place = () => {
      for (const o of carved) o.focus.az = Math.atan2(...(leather.where(o.scene, o.at), [o.at[0], o.at[2]]));
      leather.where(carved[picture].scene, belt.at);
      belt.focus.az = carved[picture].focus.az;
    };
    place();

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
      return bull.wake();
    };
    // From the desk he is no taller than a thumbnail. Whoever has nothing else in hand is taken nearer while he opens his eyes, and home again when he sleeps.
    const free = () => !rig.busy && !ctx.ui?.panel && !ctx.walk.busy && !ctx.ceremony.busy;
    const meet = () => {
      const near = rig.state.dist > 26 && rig.idle > 1 && free();
      if (near) rig.flyTo({ at: [0, -5.1, 10], dist: wide() ? 13 : 21, az: 0, el: 0.12, seconds: 2.4 });
      wake().then(() => {
        if (near && rig.idle > 9 && free()) rig.home({ seconds: 3.6 });
      });
    };
    ctx.eggs.define('bull-on-the-buckle', async () => {
      await rig.flyTo({ at: [0, -5.1, 10], dist: wide() ? 11 : 19, az: 0, el: 0.12, seconds: 2 });
      await wake();
    });
    ctx.eggs.define('makers-mark', () => rig.flyTo({ ...toLabel(), seconds: 2.8 }));

    if (import.meta.env?.DEV)
      ctx.base.dev = {
        leather,
        text,
        bull,
        key,
        given,
        print,
        objects,
        under,
        look,
        get done() {
          return done;
        },
      };
    return {
      update(dt, t) {
        updateLook(ctx, t);
        leather.update(dt);
        text.update(dt);
        key.update(dt);
        bull.update(dt);
        given.update(dt);
        objects.update();
        if (key.playing !== playing) {
          playing = key.playing;
          if (playing && !ctx.calm) leather.turn(TUNE);
        }
        place();
        const s = rig.state;
        under.turn.visible = s.el < 0.02;
        objects.show(s.el > -1.1);
        key.key.visible = Math.cos(s.az) < 0.32 || Math.abs(s.el) > 1.15; // drawn only where the base does not hide it
        if (s.el > -0.2) {
          under.turn.rotation.y = s.az; // while nobody looks, the label turns to be read
          under.where(LABEL, touches[4].at);
          under.where(COIN, coin.at);
        }
        seen = s.el < -0.35 && outside() ? seen + dt : 0;
        if (seen > 1 && seen - dt <= 1) ctx.discover('makers-mark');
        if ((look_ -= dt) > 0 || !ctx.entered) return;
        look_ = 0.4;
        if (!owed) owed = ctx.shaker.total >= 100 && ctx.memory.get('woken', 0) < Math.floor(ctx.shaker.total / 100);
        if (!owed || bull.awake || ctx.shaker.energy > 0.2 || rig.busy) return;
        if (front()) meet();
        else if (!told) {
          told = true;
          ctx.say('The base creaks. Someone has counted to a hundred.', { who: 'narrator' });
          ctx.audio.play('creak', { at: ctx.base.plaque.at, gain: 0.5 });
        }
      },
      /** What nobody sees at first (the underside, the bull's breath) is made ready early, or the label would come late to whoever looks for it at once. */
      ahead: () => ctx.engine.rehearsal.run(room),
      dispose() {
        gone = true;
        off.forEach((f) => f());
        for (const o of [...touches, ...carved, belt]) ctx.touch.remove(o);
        for (const m of [base, buckle]) {
          m.geometry.dispose();
          m.removeFromParent();
        }
        for (const p of [print, leather, metal, below, placed, text, key, bull, under, desk, objects, look.tCaustic.value]) p.dispose();
      },
    };
  },
};
