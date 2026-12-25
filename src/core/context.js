import { flags } from './flags.js';
import { Bus } from './bus.js';
import { Clock } from './clock.js';
import { Quality, remember } from './quality.js';
import { createSharedUniforms, kitMaterial, makeMaterial } from './material.js';
import { Engine } from './engine.js';
import { Terrain } from './heightfield.js';
import { Wind } from './wind.js';
import { Lights } from './lights.js';
import { Ink } from './ink.js';
import { Touch } from './touch.js';
import { Colliders } from './colliders.js';
import { Stage } from './stage.js';
import { TopDown } from './topdown.js';
import { Memory } from './memory.js';
import { Keep } from '../store/keep.js';
import { createServices } from './services.js';
import { P, col, css } from './palette.js';
import * as layout from './layout.js';
import { DoubleSide, Vector3 } from 'three';

// `ctx` is the one object passed to every module. Services that other modules provide start as harmless
// stand-ins (services.js), so any module can call them before, or without, the real thing.
export function createContext(canvas, { replace = false } = {}) {
  const bus = new Bus();
  const quality = new Quality(bus);
  remember(quality, () => (flags.guest ? sessionStorage : localStorage)); // what a guest's visit teaches ends with the tab
  const u = createSharedUniforms();
  const clock = new Clock({ time: flags.time, seed: flags.seed });
  const engine = new Engine(canvas, { u, quality, bus, replace });
  pace.software = engine.software;
  const ctx = {
    flags,
    bus,
    quality,
    u,
    clock,
    engine,
    renderer: engine.renderer,
    scene: engine.scene,
    room: engine.room,
    roomFrame: engine.roomFrame,
    camera: engine.camera,
    view: engine.view,
    P,
    col,
    css,
    layout,
    mat: { kit: kitMaterial(u), kitTwo: kitMaterial(u, { side: DoubleSide }), make: (o) => makeMaterial(u, o) },
    calm: flags.calm || matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  ctx.terrain = new Terrain();
  ctx.wind = new Wind(u);
  ctx.lights = new Lights(u);
  ctx.ink = new Ink(engine.renderer, u, 2048, 2560); // all the signs of the globe cover two thirds of it: parts load in any order, and that needs some air
  ctx.touch = new Touch(ctx);
  ctx.colliders = new Colliders();
  ctx.stage = new Stage(ctx);
  ctx.topdown = new TopDown(engine.renderer, u);

  // Services other modules provide: stand-ins now, filled in by their owners (see services.js).
  Object.assign(ctx, createServices(ctx));
  const signed = new Keep(),
    last = (home) => signed.session(home)?.visitorId; // whose globe it was last time; main.js knows for certain once the gate has opened
  ctx.memory = new Memory({ id: (flags.params.get('store') !== 'local' && last('api')) || last('local') });

  /** One quiet line at the edge of the interface. o.who: 'coyote', 'horse', 'narrator' ...; o.kind: 'say' | 'sound' (a caption) | 'note'; o.seconds. */
  ctx.say = (text, o = {}) => bus.emit('say', { text, kind: 'say', ...o });
  /** Shake the globe. strength 0..1. Implemented by shake.system.js, which listens for 'shake'. */
  ctx.shake = (strength = 1, o = {}) => bus.emit('shake', { strength, ...o });
  /** A secret was found. Implemented by eggs/index.js. Safe to call again: only the first time counts. */
  ctx.discover = (id, o = {}) => bus.emit('egg:found', { id, ...o });
  /** Momentary tip of the globe in radians (y: turn), written by the shake system, applied by the camera rig. */
  ctx.wobble = { x: 0, z: 0, y: 0 };
  /** Which way is down inside the globe, a unit vector. Written each frame by the camera rig from the wobble and the tilt of the phone; snow falls along it, the bubble flees it. */
  ctx.gravity = new Vector3(0, -1, 0);
  /** Whose globe this is: { firstName, since: epoch ms, mine: bool, shareId, brandCount }. Announced as 'owner'. */
  ctx.owner = null;
  ctx.setOwner = (o) => {
    ctx.owner = o;
    bus.emit('owner', o);
  };
  ctx.store = null;
  ctx.visitor = null;

  engine.updaters.push({
    update: (dt, t) => {
      ctx.wind.update(dt, t);
      ctx.lights.update();
      ctx.touch.update(dt);
    },
  });
  engine.prepasses.push(() => ctx.ink.flush());
  bus.on('context:restored', () => {
    ctx.ink.paintAll();
    ctx.lights.dirty = true;
    ctx.topdown.capture(ctx.scene);
  });
  bus.on('calm', ({ on }) => {
    ctx.calm = on;
  });
  return ctx;
}

/** Load the font families, then let the ink atlas paint. */
export async function loadFonts(ctx, extra = '') {
  const sample = 'Saddledome 2027 ’é' + extra;
  let late = true;
  const here = ctx.ink.loadGlyphs(sample).then(() => {
    late = false;
  });
  await Promise.race([here, new Promise((r) => setTimeout(r, 2500))]);
  ctx.ink.fontsReady = true;
  ctx.ink.paintAll();
  if (late) here.then(() => ctx.ink.paintAll()); // on a slow line everything is written once more when our own letters have come
}

const pace = { software: false };
/** The next frame; or a little later, where the graphics processor is so busy that none comes. (A processor that draws by itself is busy all the time while its programs are made.) */
export const nextFrame = () =>
  new Promise((r) => {
    const t = setTimeout(r, document.hidden || pace.software ? 16 : 100);
    if (!document.hidden)
      requestAnimationFrame(() => {
        clearTimeout(t);
        r();
      });
  });

const turns = new WeakMap();
/** In a frame everyone comes in the order of the systems, no matter who was ready first. */
function inTurn(list, item, order) {
  turns.set(item, order);
  let at = list.length;
  for (let i = list.length - 1; i >= 0; i--) {
    const o = turns.get(list[i]);
    if (o > order) at = i;
    else if (o !== undefined) break;
  }
  list.splice(at, 0, item);
}

/** Run systems and pieces across frames. `systems` and `pieces` are module default exports.
 *  after: the first picture, if its programs are still being compiled. A system that draws while it is built says so (draws: true) and waits for that:
 *  its question to the graphics card would be answered after all of theirs, and the page would stand still until then.
 *  onProgress(share, id, draws): draws is true while such a system is still to come. */
export async function buildWorld(
  ctx,
  { systems, pieces, onProgress = () => {}, sliceMs = 12, eager = false, partial = false, after = null },
) {
  const jobs = [],
    { updaters, prepasses } = ctx.engine;
  let clear = !after;
  const open = () => {
    clear = true;
  };
  after?.then(open, open);
  for (const s of [...systems].sort((a, b) => (a.order ?? 50) - (b.order ?? 50)))
    jobs.push({
      id: s.id,
      draws: s.draws,
      run: async () => {
        const live = await s.init(ctx),
          o = s.order ?? 50;
        if (live) {
          (ctx.systems ??= {})[s.id] = live;
          if (live.update) inTurn(updaters, live, o);
          if (live.prepass) inTurn(prepasses, live.prepass, o);
        }
      },
    });
  for (const p of pieces.flat())
    jobs.push({
      id: p.id,
      run: async () => {
        ctx.stage.build(p, { eager });
      },
    });
  let t0 = performance.now(),
    done = 0;
  const total = jobs.length;
  while (jobs.length) {
    // The animals wait until the workshop has their models, and other things go first.
    let i = jobs.findIndex((j) => (clear || !j.draws) && (!ctx.works || ctx.works.has(j.id)));
    if (i < 0) {
      i = 0;
      if (jobs[0].draws) await after;
      await ctx.works?.ready(jobs[0].id);
    }
    const [j] = jobs.splice(i, 1);
    if (j.draws) await ctx.engine.quiet?.(); // nothing else in the queue its questions would have to wait for
    const began = performance.now();
    try {
      await j.run();
    } catch (e) {
      console.error(`[build] "${j.id}" failed`, e);
      (ctx.failed ??= []).push(j.id);
    }
    (ctx.built ??= []).push([j.id, performance.now() - began]);
    onProgress(
      ++done / total,
      j.id,
      jobs.some((q) => q.draws),
    );
    if (performance.now() - t0 > sliceMs) {
      await nextFrame();
      t0 = performance.now();
    }
  }
  if (!partial) {
    await after;
    await finishWorld(ctx);
  }
}

/** After pieces exist: bake the shadow proxy and the top-down plan. Safe to call again. */
export async function finishWorld(ctx) {
  ctx.stage.bakeProxy();
  ctx.scene.updateMatrixWorld(true);
  ctx.topdown.capture(ctx.scene);
  await ctx.topdown.read;
  if (!ctx._stageHooked) {
    ctx._stageHooked = true;
    ctx.engine.updaters.push({ update: (dt, t) => ctx.stage.update(dt, t, ctx.camera, ctx.quality.s.lodBias) });
  }
  ctx.engine.shadowDirty = true;
  ctx.bus.emit('world:built');
}
