// Development viewer for single modules. Not part of the build.
//   /harness.html?pieces=dome,hat&systems=sky,ground,rockies&hour=14
// Drive it from tools/shot.mjs, or by hand: drag to orbit, wheel to zoom.
import { Vector3 } from 'three';
import { flags } from './core/flags.js';
import { createContext, buildWorld, loadFonts } from './core/context.js';
import { systemLoaders, pieceLoaders, loadModules } from './world/index.js';
import { ANCHORS, GROUND } from './core/layout.js';
import { DEG } from './core/random.js';

const q = flags.params,
  list = (k, d) => (q.has(k) ? q.get(k).split(',').filter(Boolean) : d);
const canvas = document.getElementById('c');
const ctx = createContext(canvas);
window.ctx = ctx;
ctx.clock.start();
if (q.has('hour')) ctx.clock.scrubHours = Number(q.get('hour'));
if (q.has('cover')) ctx.u.uSnowCover.value = Number(q.get('cover'));

const wantS = q.get('systems') === 'all' ? null : list('systems', ['sky', 'ground', 'rockies', 'river']);
const wantP = q.get('pieces') === 'all' ? null : list('pieces', []);
const cam = { az: 0.3, el: 0.25, dist: 6, target: new Vector3(0, GROUND + 0.6, 0), fov: 35, focus: null };

function place() {
  const c = ctx.camera,
    { az, el, dist, target } = cam;
  c.fov = cam.fov;
  c.near = Math.max(0.012, dist * 0.03);
  c.far = dist + 60;
  c.position.set(
    target.x + Math.sin(az) * Math.cos(el) * dist,
    target.y + Math.sin(el) * dist,
    target.z + Math.cos(az) * Math.cos(el) * dist,
  );
  c.lookAt(target);
  c.updateProjectionMatrix();
  c.updateMatrixWorld(true);
  const v = ctx.view;
  v.inside = !ctx.engine.glassUniforms || c.position.length() < 9.9 || q.get('inside') === '1';
  v.dist = dist;
  v.target.copy(target);
  v.focus = cam.focus ?? dist;
  c.userData.aperture = cam.aperture ?? Math.min(1, 0.9 / Math.max(0.35, Math.sqrt(dist)));
  if (!ctx.systems?.camera) ctx.roomFrame.rotation.y = az; // the desk turns with the viewer, as the camera rig makes it do in the app
  v.shadowCenter.copy(target);
  v.shadowRadius = Math.min(9.6, Math.max(1.4, dist * 0.9));
}
/** view({ az, el in degrees, d distance, t: [x,y,z] or anchor name, ty extra height, fov }) */
function view(o = {}) {
  if (o.az != null) cam.az = o.az * DEG;
  if (o.el != null) cam.el = o.el * DEG;
  if (o.d != null) cam.dist = o.d;
  if (o.fov != null) cam.fov = o.fov;
  cam.focus = o.focus ?? null;
  cam.aperture = o.ap ?? null;
  if (o.t && !Array.isArray(o.t)) {
    const a = typeof o.t === 'string' ? ANCHORS[o.t] || ctx.stage.get(o.t)?.at : o.t;
    if (!a) throw new Error(`no anchor or piece "${o.t}"`);
    cam.target.set(a.x, ctx.terrain.heightAt(a.x, a.z), a.z);
    if (o.rel) cam.az += a.h;
  } else if (o.t) cam.target.set(...o.t);
  if (o.dx) cam.target.x += o.dx;
  if (o.dy != null) cam.target.y += o.dy;
  if (o.dz) cam.target.z += o.dz;
  if (o.hour != null) {
    ctx.clock.scrubHours = o.hour;
    ctx.sky?.refresh?.();
  }
  if (o.cover != null) ctx.u.uSnowCover.value = o.cover;
  place();
  if (o.run) run(o.run);
}
/** The finest details of whatever this view comes close to. The app builds all of them in idle time; a picture needs only its own. */
function refine() {
  const c = ctx.camera.position,
    bias = ctx.quality.s.lodBias;
  for (const h of ctx.stage.pending())
    if (h.force === 2 || Math.max(0, c.distanceTo(h.sphere.center) - h.sphere.radius * 0.8) < (h.def.lod || [2.4])[0] * bias) {
      ctx.stage.detail(h, 2);
      h.shown = null;
    }
  if (cam.dist < 5) for (const r of ctx.rigs || []) if (r.pending) r.finish();
}
function frames(n = 2, dt = 1 / 30) {
  for (let i = 0; i < n; i++) {
    place();
    if (!i) refine();
    ctx.engine.tick(dt);
  }
  ctx.renderer.getContext().finish();
}

/** Let time pass without drawing the scene (simulations still run). */
function run(seconds, step = 1 / 30) {
  const e = ctx.engine;
  for (let i = 0; i < seconds / step; i++) {
    e.time += step;
    e.frame++;
    ctx.u.uTime.value = e.time;
    for (const s of e.updaters) s.update(step, e.time);
    for (const p of e.prepasses) p(step, e.time);
  }
}

async function boot() {
  const T = [performance.now()],
    mark = () => T.push(performance.now());
  const systems = (await loadModules(systemLoaders, wantS)).filter((x) => wantS || x.id !== 'camera'),
    pieces = await loadModules(pieceLoaders, wantP, ['swatch', 'people']);
  mark();
  await buildWorld(ctx, { systems, pieces, eager: !!wantP && wantP.length < 4 });
  mark();
  await loadFonts(ctx, q.get('owner') || '');
  mark();
  // the same announcements the app makes, for a made-up visitor (?owner=Name to change it, ?events=0 to skip)
  ctx.visitor = { firstName: q.get('owner') || 'Riley' };
  if (q.get('events') !== '0') {
    ctx.setOwner({ firstName: q.get('owner') || 'Riley', since: ctx.clock.now(), mine: true, shareId: 'demo', stampCount: 0 });
    ctx.bus.emit('ready');
    ctx.entered = true;
    ctx.bus.emit('entered', { visitor: ctx.visitor, owner: ctx.owner });
  }
  if (q.has('hour')) {
    ctx.clock.scrubHours = Number(q.get('hour'));
    ctx.sky?.refresh?.();
  }
  view({ t: list('t', [])[0] || pieces.flat()[0]?.anchor || [0, GROUND + 0.6, 0], dy: 0.5 });
  frames(3);
  mark();
  if (!flags.still) {
    ctx.engine.start(() => place());
    let down = null;
    canvas.addEventListener('pointerdown', (e) => {
      down = [e.clientX, e.clientY];
    });
    addEventListener('pointermove', (e) => {
      if (!down) return;
      cam.az -= (e.clientX - down[0]) * 0.006;
      cam.el = Math.max(-0.3, Math.min(1.5, cam.el + (e.clientY - down[1]) * 0.006));
      down = [e.clientX, e.clientY];
    });
    addEventListener('pointerup', () => {
      down = null;
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        cam.dist *= Math.exp(e.deltaY * 0.001);
      },
      { passive: true },
    );
  }
  const few = !!wantP && wantP.length < 4,
    count = (g) => (g ? g.index.count / 3 : '-'); // '-': not built, because no picture asked for it
  return {
    times: T.slice(1).map((t, i) => Math.round(t - T[i])),
    pieces: [...ctx.stage.pieces.values()].map((h) => ({ id: h.id, tris: [0, 1, 2].map((d) => count(h.geos[d])) })),
    rigs: [...(ctx.rigs || [])].map((r) => ({
      id: r.name,
      tris: [0, 1, 2].map((d) => (d < 2 || few || !r.pending ? count(r.geo(d)) : '-')),
    })),
    systems: Object.keys(ctx.systems || {}),
    failed: ctx.failed || [],
    stats: ctx.engine.stats,
  };
}
window.harness = { ctx, view, frames, run, cam, ready: boot() };
