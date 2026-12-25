import { Vector3 } from 'three';
import { R } from '../core/layout.js';
import { clamp, lerp, smoothstep } from '../core/random.js';
import { Flight } from '../core/camera/path.js';
import { Fall } from './globelet/fall.js';
import { Foot } from './globelet/foot.js';
import { Little } from './globelet/little.js';
import { SIZE, prizeOf } from './globelet/place.js';
import { BULGE, Portal } from './globelet/portal.js';
import { Stand } from './globelet/stand.js';

// The globe within the globe. On the midway one can win a snow globe, and the middle one on the shelf of the booth holds this same world at
// this same moment. Whoever comes close enough falls into it and stands before the big one again.
//
//   globelet/place.js    where it stands, and how the booth round it is built
//   globelet/stand.js    how it looks in passing: a souvenir among souvenirs
//   globelet/little.js   the picture: the world a second time, from a camera K times as far away
//   globelet/cast.js     who appears in it, in how much detail; and what need not be drawn behind the walls of the booth
//   globelet/portal.js   the glass that shows it: the shader of the big glass
//   globelet/foot.js     what it stands on: the base of the big one, buckle and all
//   globelet/fall.js     the way through
//
// But for the souvenir nothing of this is drawn, or kept in graphics memory, while the visitor is elsewhere.
const ID = 'globe-in-globe',
  LINE = 'It holds this same Dome and this same snow, at this same moment.';
const BASE = 90; // pixels: from this width on the ball stands on the base of the big one
const STAND = 5.45 * SIZE; // from here it looks as the big globe looks from the chair before the desk
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3]; // each globe further in rings one step higher
const NEAR = 3,
  LEAST = 24,
  FEW = 200,
  KEEP = 25; // within so many units; pixels it must be wide; pixels below which every second frame will do, or every fourth below a quarter of that; seconds until its memory is given back

function build(ctx) {
  const { engine, camera, view, bus, rig } = ctx,
    prize = prizeOf(ctx),
    { at, r, h: front } = prize, // front: the heading from which the shelf can be seen
    K = R / r,
    hub = new Vector3(...at),
    v = new Vector3();
  const shop = ctx.stage.get(prize.id),
    stand = new Stand(ctx, prize),
    little = new Little(ctx, prize, K),
    portal = new Portal(ctx, at, K),
    foot = new Foot(ctx, at, K, front, shop, stand),
    fall = rig.pilot ? new Fall(ctx, at, K, front) : null,
    { cost } = little;
  let time = 0,
    turn = 0,
    open = 0,
    px = 0,
    idle = 0,
    seen = 0,
    held = 0,
    told = -1e3,
    taken = false,
    fresh = false,
    playing = false,
    look = 0;

  // Drawn by somebody else's hand, a postcard for example, it still needs a picture for that camera.
  portal.mesh.onBeforeRender = (_, __, cam) => {
    little.cast.open();
    if (!open) return;
    if (!taken && cam === camera && little.aim(cam)) portal.show(little.take(cam, time), little.eye, little.lens);
    taken = false;
    portal.aim(cam, engine.H, Math.max(cam.near * 1.01, -v.copy(hub).applyMatrix4(cam.matrixWorldInverse).z));
  };

  /** From behind the booth its back wall hides the shelf. */
  const ahead = () => (camera.position.x - at[0]) * Math.sin(front) + (camera.position.z - at[2]) * Math.cos(front) > -0.2;
  /** How much of the picture the ball takes up, 0..1, if it is somewhere in the middle of it. */
  const share = () => {
    v.copy(hub).project(camera);
    return Math.abs(v.x) < 0.6 && Math.abs(v.y) < 0.6 ? px / Math.min(engine.H, engine.W * 1.25) : 0;
  };
  function found() {
    if (time - told < 90) return;
    told = time;
    const first = !ctx.eggs.found.has(ID);
    if (!ctx.walk.shows(ID)) ctx.say(LINE, { seconds: first ? 7 : 5 });
    ctx.discover(ID);
  }
  /** The heading from which it is reached most easily, and how much is in the way: nothing at all is 0. */
  const way = (dist, el, turns) => {
    let az = front,
      least = Infinity;
    for (const t of turns) {
      const f = new Flight(rig.pilot, rig.pilot.settle(hub, front + t, el, dist)),
        c = f.hits * 10 + f.cost;
      if (c < least) {
        least = c;
        az = front + t;
      }
    }
    return { az, least };
  };
  /** Glide up to it, until it stands before the visitor as the big one stands on the desk. The booth has walls and a roof: who comes from behind is led round by the front. */
  const visit = async ({ dist = STAND, el = 0.16, turn = null, seconds } = {}) => {
    for (let again = 0; again < 2; again++) {
      const turns = turn == null ? [0.1, 0.25, -0.05, -0.2] : [turn];
      // it got caught somewhere: a step back
      if (again) {
        if (!(await rig.flyTo({ at: [0, -1, 0], dist: 7, az: front, el: 0.45 }))) return false;
      }
      const free = ahead() && camera.position.distanceTo(hub) < 1 ? 3 : 0.004; // whoever stands before the shelf already may brush past the wares
      if (way(dist, el, turns).least > free && !(await rig.flyTo({ at, dist: 2.4, az: way(2.4, 0.4, [0, 0.25, -0.2]).az, el: 0.4 })))
        return false;
      if (!(await rig.flyTo({ at, dist, az: way(dist, el, turns).az, el, seconds }))) return false;
      if (camera.position.distanceTo(hub) < 1.3 * dist) return true;
    }
    return false;
  };
  const target = ctx.touch.add({
    id: 'globelet',
    name: 'The globe in the middle',
    meaning: 'A prize like the others on the shelf, and yet the view in it looks familiar.',
    at,
    r: 1.12 * r,
    order: 37,
    piece: prize.id,
    // a double tap leads to the same place, on every screen
    focus: () => ({ dist: STAND * Math.sqrt(rig.pilot?.lens.least ?? 1), az: front, el: 0.16 }),
    act() {
      stand.stir(1);
      ctx.audio.play('glass.tap', { at, gain: 0.3, rate: 1.9, caption: 'A very small storm' });
    },
  });

  const off = [
    bus.on('touch', async ({ id }) => {
      if (id !== 'globelet' || playing) return;
      // who knocks on this glass knocks on his own sky
      if (open >= 1 && share() > 0.4) {
        if (time - held > 2) {
          held = time;
          ctx.shake(0.55, { how: 'globelet' });
          found();
        }
        return;
      }
      if (!rig.busy) {
        held = time + 1e6;
        const there = await visit();
        held = time;
        if (there) found();
      }
    }),
    bus.once('detailed', () => little.cast.gather()), // what takes time is made before anybody comes
    bus.on('quality', () => little.release()),
    bus.on('resize', () => little.release()),
    bus.on('context:restored', () => little.release()),
  ];

  ctx.eggs.define(ID, async () => {
    if (playing || !fall || !ctx.ceremony.begin(ID, 40)) return;
    playing = true;
    const wait = (s) => new Promise((f) => setTimeout(f, s * 1000)),
      { leg } = ctx.walk,
      gone = () => leg !== ctx.walk.leg; // a guided walk is somewhere else by now
    try {
      if (
        !(await visit({ dist: 0.62, turn: 0.15, el: 0.22, seconds: ctx.calm ? undefined : 4.6 })) ||
        gone() ||
        !(await visit({ turn: -0.2, seconds: 3.4 }))
      )
        return;
      await wait(0.6);
      found();
      await wait(3.4);
      if (fall.pilot.path || !open || gone()) return;
      const { count } = fall;
      fall.auto = ctx.calm ? 0 : 0.34;
      for (let i = 0; i < 80 && fall.count === count && (fall.auto || fall.diving); i++) await wait(0.1);
      await wait(5);
      if (!fall.pilot.path && rig.idle > 4 && !gone()) await rig.home({ seconds: 4 }); // unless the visitor has found something else to do
    } finally {
      playing = false;
      ctx.ceremony.end(ID);
    }
  });

  return {
    prize,
    stand,
    little,
    portal,
    foot,
    fall,
    get open() {
      return open;
    },
    get px() {
      return px;
    },
    update(dt) {
      time += dt;
      little.cast.open();
      if ((look -= dt) < 0) {
        look = 1.5;
        little.cast.watch();
      }
      stand.update(dt, shop ? (shop.hidden ? -1 : (shop.shown ?? 0)) : camera.position.distanceTo(hub) < 2.5 ? 2 : 1);
      fall?.update(dt);
      if (!open) return;
      // what is looked at is sharp: the ball and everything in it, and nearly so the base
      const z = -v.copy(hub).applyMatrix4(camera.matrixWorldInverse).z,
        w = open * smoothstep(0.16, 0.34, share());
      if (z > BULGE && w > 0) {
        view.focus = Math.exp(lerp(Math.log(Math.max(1e-3, view.focus)), Math.log(z - BULGE), w));
        camera.userData.aperture *= lerp(1, 0.55, w);
      }
      seen = w > 0 && share() > 0.46 && open >= 1 && !fall?.falling ? seen + dt : 0;
      if (seen > 1 && !ctx.eggs.found.has(ID)) found();
    },
    prepass(dt) {
      taken = true;
      cost.calls = cost.triangles = 0; // this frame is provided for: whoever draws without coming by here is somebody else
      const far = view.inside ? camera.position.distanceTo(hub) : 1e3;
      px = far < NEAR && ahead() ? little.aim(camera) : 0;
      if (far < 2 * NEAR) foot.prepare();
      foot.update(view.inside ? dt : 1, px / engine.dpr > BASE, little.eye);
      const on = px / engine.dpr > LEAST,
        live = dt > 0 && !ctx.flags.still, // not a photograph
        dark = on && live && little.renew(time, !!fall?.diving); // this frame is for its shadows
      if (!little.texture && (dark || (!on && !open))) return;
      open = ctx.flags.still ? +on : view.inside ? clamp(open + (on ? dt : -dt) / 0.35) : 0;
      idle = on ? 0 : idle + dt;
      portal.mesh.visible = open > 0;
      portal.open = smoothstep(0, 1, open);
      stand.whole = open < 1;
      if (!on) {
        if (idle > KEEP) little.release();
        return;
      }
      const whole = !!fall?.falling && little.distance < 1.5 * fall.gate; // the last steps, in full detail
      const wide = px / engine.dpr;
      const rest = dark || (live && fresh && !whole && engine.shadowDirty); // the big shadows have a frame of their own as well
      fresh = false;
      if (!dark) turn++;
      if (!rest && (wide > FEW || turn % (wide > FEW / 4 ? 2 : 4) === 0 || !little.texture || ctx.flags.still)) {
        portal.show(little.take(camera, time, whole), little.eye, little.lens);
        fresh = true;
        engine.shadowRests = live && !whole;
      }
      if (open >= 1 && little.cast.draw(camera)) view.dist = Math.max(view.dist, fall?.falling ? 30 : 10); // for the engine, which draws the shadows on the shelf less often now; the rig writes it anew in every frame
      const { wobble: b } = ctx;
      if (fall?.diving && fall.over < fall.s.x && Math.abs(b.x) + Math.abs(b.y) + Math.abs(b.z) < 1e-3 && fall.fills(little.eye)) {
        fall.through(little.eye);
        little.cast.settle();
        foot.hold(false);
        ctx.audio.play('chime', { rate: SCALE[(fall.count - 1) % SCALE.length], gain: 0.8 });
        if (playing) return;
        found();
        if (fall.count === 3) ctx.say('Three globes down, and still the same snow.');
      }
    },
    dispose() {
      for (const f of off) f?.();
      ctx.touch.remove(target);
      stand.dispose();
      fall?.dispose();
      little.dispose();
      foot.dispose();
      portal.dispose();
    },
  };
}

export default {
  id: 'globelet',
  order: 60,
  init(ctx) {
    let live = null; // the booth, like everything that stands on the land, is built after the systems
    const off = ctx.bus.on('world:built', () => {
      if (!live && ctx.glass.uniforms) live = build(ctx);
    });
    return {
      get prize() {
        return live?.prize;
      },
      get stand() {
        return live?.stand;
      },
      get little() {
        return live?.little;
      },
      get portal() {
        return live?.portal;
      },
      get fall() {
        return live?.fall;
      },
      get foot() {
        return live?.foot;
      },
      get open() {
        return live?.open ?? 0;
      },
      get px() {
        return live?.px ?? 0;
      },
      update(dt) {
        live?.update(dt);
      },
      prepass(dt) {
        live?.prepass(dt);
      },
      dispose() {
        off?.();
        live?.dispose();
      },
    };
  },
};
