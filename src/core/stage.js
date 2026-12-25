import { Mesh, Group, Matrix4, PerspectiveCamera, Vector3, Quaternion, Sphere } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, compose } from './kit.js';
import { LAYER } from './layers.js';
import { ANCHORS } from './layout.js';
import { flags } from './flags.js';
import { dirOf } from './camera/pose.js';
import { Sight, SOFT, goalOf, sight } from './sight.js';
import { narrow, run, shade, slice } from './slices.js';

// The stage holds everything that stands on the land.
//
// A PIECE is a set piece placed at an anchor from layout.js:
//
//   export default {
//     id: 'marquee',
//     anchor: 'marquee',            // name in ANCHORS, or { x, z, h }
//     lod: [2.6, 11],              // camera distance to the piece's surface: closer than 2.6 detail 2, closer than 11 detail 1, else 0
//     static(k, ctx, h) { ... },   // build with Kit in LOCAL space (origin on the ground, +z front). Runs once per detail: read k.d
//     setup(ctx, h) { ...; return { update(dt, t) {}, dispose() {} }; },  // optional: moving parts, touchables, lamps, colliders
//   };
//
// Static geometry is baked into world space: one mesh, one draw call per piece at any moment.
// The handle `h` offers: h.id, h.at {x,y,z,h}, h.matrix, h.world([x,y,z]), h.dir([x,y,z]), h.group (Object3D at the anchor),
//   h.mesh(name, k => {...}, { parent, at, rot, detail, cast, two }), h.touch({...}), h.lamp({...}), h.solid({...}), h.api (free slot for other modules).
//
// Which detail is drawn (choose, below): the finest one of what the visitor flies to, from the moment the camera sets off, and of whatever else is near
// and sharp; the middle one of the rest; the coarsest of what is far away or lost in the blur. All of it within what a frame may cost.
const PAUSE = 45; // what a piece gives up to the budget on a flight it takes back at the end of it, and otherwise after so many choices. Or it would flicker whenever a frame stands at its limit
const SPARE = 2.2; // so many times as far away as its finest detail was made for, a sharp piece may still have it when there are triangles to spare
const cost = (h, d, now, then = null) => (h.geos[d] ? Math.max(run(h.geos[d], now), then ? run(h.geos[d], then) : 0) / 3 : 0); // then: in the picture that the camera flies to
/** From detail d to the next, unless somebody holds it there. Returns what that saves, as a negative number. */
const lower = (h, d, now, then) => {
  if (h.want !== d || h.force != null) return 0;
  h.want = d - 1;
  return cost(h, d - 1, now, then) - cost(h, d, now, then);
};
/** A row of lanterns or a shore is no ball. Its parts are, each about a step wide: so the budget knows which of them are near, sharp and in the picture. */
function parts(g, whole) {
  if (!g.boundingBox) g.computeBoundingBox();
  const {
      boundingBox: { min, max },
      attributes: {
        position: { array: p },
      },
    } = g,
    w = max.x - min.x,
    l = max.z - min.z,
    side = Math.max(1, Math.max(w, l) / 6);
  if (Math.max(w, l) < 1.6) return [whole];
  const n = Math.ceil(w / side + 1e-6),
    m = Math.ceil(l / side + 1e-6),
    box = new Float32Array(n * m * 6);
  for (let i = 0; i < box.length; i++) box[i] = i % 6 < 3 ? Infinity : -Infinity;
  for (let v = 0; v < p.length; v += 3) {
    const o = (Math.min(n - 1, Math.floor((p[v] - min.x) / side)) * m + Math.min(m - 1, Math.floor((p[v + 2] - min.z) / side))) * 6;
    for (let k = 0; k < 3; k++) {
      const q = p[v + k];
      if (q < box[o + k]) box[o + k] = q;
      if (q > box[o + 3 + k]) box[o + 3 + k] = q;
    }
  }
  const out = [];
  for (let o = 0; o < box.length; o += 6)
    if (box[o] <= box[o + 3]) {
      const a = new Vector3().fromArray(box, o),
        b = new Vector3().fromArray(box, o + 3);
      out.push(new Sphere(a.clone().add(b).multiplyScalar(0.5), a.distanceTo(b) / 2 + 0.05));
    }
  return out;
}
export class Stage {
  constructor(ctx) {
    this.ctx = ctx;
    this.pieces = new Map();
    this.updaters = [];
    this.ran = []; // the last picture in which the shadows and each prepass of the engine ran
    this.owed = 0; // triangles of those that rest just now
    this._v = new Vector3();
  }
  /** Build one piece. Detail 1 and 0 now; detail 2 now (`eager`) or later in idle time. */
  build(def, { eager = false } = {}) {
    const { ctx } = this;
    const a = typeof def.anchor === 'string' ? ANCHORS[def.anchor] : def.anchor || { x: 0, z: 0, h: 0 };
    if (!a) throw new Error(`piece "${def.id}": unknown anchor "${def.anchor}"`);
    const y = def.y ?? a.y ?? ctx.terrain.heightAt(a.x, a.z);
    const at = { x: a.x, y, z: a.z, h: a.h ?? 0 };
    const matrix = compose([at.x, at.y, at.z], [0, at.h, 0], def.scale ?? 1, new Matrix4());
    const q = new Quaternion().setFromRotationMatrix(matrix);
    const group = new Group();
    group.name = def.id;
    group.matrixAutoUpdate = true;
    matrix.decompose(group.position, group.quaternion, group.scale);
    ctx.scene.add(group);
    group.updateMatrixWorld(true);
    const h = {
      id: def.id,
      def,
      at,
      matrix,
      group,
      meshes: {},
      geos: {},
      api: {},
      world: (p, out = new Vector3()) => out.set(p[0], p[1], p[2]).applyMatrix4(matrix),
      dir: (p, out = new Vector3()) => out.set(p[0], p[1], p[2]).applyQuaternion(q),
      mesh: (name, fn, o = {}) => {
        const k = new Kit({ detail: o.detail ?? 2, name: `${def.id}:${name}` });
        fn(k);
        const m = new Mesh(k.build(), o.two ? ctx.mat.kitTwo : ctx.mat.kit);
        m.name = `${def.id}:${name}`;
        m.customDepthMaterial = m.material.depthMaterial;
        m.position.set(...(o.at || [0, 0, 0]));
        m.rotation.set(...(o.rot || [0, 0, 0]));
        m.receiveShadow = true;
        if (o.cast !== false) {
          m.castShadow = true;
          m.layers.enable(LAYER.SHADOW);
          shade(m, ctx);
        }
        (o.parent || group).add(m);
        return m;
      },
      touch: (t) => ctx.touch.add({ piece: def.id, ...t, at: h.world(t.at || [0, 0, 0]).toArray() }),
      lamp: (l) => ctx.lights.add({ ...l, at: h.world(l.at).toArray() }),
      solid: (s) => ctx.colliders.add({ ...s, at: h.world(s.at || [0, 0, 0]).toArray(), h: at.h + (s.h || 0) }),
      gap: (s) => ctx.colliders.gap({ ...s, at: h.world(s.at || [0, 0, 0]).toArray(), h: at.h + (s.h || 0) }),
    };
    if (def.static) {
      this.detail(h, 1);
      this.detail(h, 0);
      if (eager) this.detail(h, 2);
      h.geos[1].computeBoundingSphere();
      h.sphere = h.geos[1].boundingSphere.clone();
      h.parts = parts(h.geos[2] ?? h.geos[1], h.sphere);
    } else h.sphere = new Sphere(new Vector3(at.x, at.y, at.z), 0.5);
    this.pieces.set(def.id, h);
    if (def.setup) {
      const live = def.setup(ctx, h);
      if (live) {
        h.live = live;
        if (live.update) this.updaters.push(live);
      }
    }
    return h;
  }
  /** Make sure a detail level exists. made: its geometry, if the workshop has built it (works/index.js). */
  detail(h, d, made = null) {
    if (h.geos[d] || !h.def.static) return h.meshes[d];
    if (!made) {
      const k = new Kit({ detail: d, name: h.id });
      k.stack = [h.matrix.clone()];
      h.def.static(k, this.ctx, h);
      made = k.build();
    }
    const g = (h.geos[d] = d ? slice(made) : made);
    if (d === 2) {
      h.late = true;
      if (h.sphere) h.parts = parts(g, h.sphere);
    }
    const m = narrow(new Mesh(g, h.def.two ? this.ctx.mat.kitTwo : this.ctx.mat.kit), this.ctx);
    m.name = `${h.id}:${d}`;
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.visible = false;
    this.ctx.scene.add(m);
    h.meshes[d] = m;
    return m;
  }
  /** Pieces whose macro geometry is still missing. */
  pending() {
    return [...this.pieces.values()].filter((h) => h.def.static && !h.geos[2]);
  }
  /** One merged mesh casts every static shadow and is drawn in the top-down map. */
  bakeProxy() {
    if (this.proxy) {
      this.proxy.geometry.dispose();
      this.proxy.removeFromParent();
    }
    const list = [...this.pieces.values()].filter((h) => h.geos[1] && h.def.shadow !== false).map((h) => h.geos[h.def.shadowDetail ?? 1]);
    if (!list.length) return null;
    const idx = list.map((g) => {
      if (g.index.array instanceof Uint32Array) return g;
      const c = g.clone();
      c.setIndex(Array.from(g.index.array));
      return c;
    });
    const g = mergeGeometries(idx, false);
    const m = new Mesh(g, this.ctx.mat.kit);
    m.name = 'static-shadow-proxy';
    m.matrixAutoUpdate = false;
    m.castShadow = true;
    m.frustumCulled = false;
    m.customDepthMaterial = this.ctx.mat.kit.depthMaterial;
    m.layers.set(LAYER.SHADOW);
    m.layers.enable(LAYER.SOLID);
    this.ctx.scene.add(m);
    this.proxy = m;
    return m;
  }
  update(dt, t, camera, bias = 1) {
    const { engine } = this.ctx; // what everything but the pieces costs: the highest of the last frames. Underway it has to keep up with the view
    this.others = Math.max(
      (engine?.stats.triangles ?? 0) + (engine?.stats.passes ? this.owing(engine) : 0) - (this.spent ?? 0),
      (this.others ?? 0) * (this.aim?.way ? 0.97 : this.aim?.arrived < 1 ? 0.9 : 0.99),
    );
    this.peak = this.spent === Infinity ? this.others : Math.max(this.others, (this.peak ?? 0) * 0.99); // remembered longer, and what counts for whoever wants more than he has: while the camera is moving, shadows and reflections now and then fall into one frame. (Infinity: somebody has told us what the rest costs)
    if (!this.rests(camera, bias)) this.choose(camera, bias);
    engine?.casters?.settle();
    for (const u of this.updaters) u.update(dt, t);
  }
  /** Shadows and reflections take turns, and seen from the desk the shadows come only in every twelfth picture or more. So the heaviest of those that rest counts as if it stood in the place
   *  of the one that has its turn: the pieces must leave room for it, or the picture in which it comes back goes over the limit. */
  owing({ pictures, stats: { passes, prepasses } }) {
    const { ran } = this;
    if (pictures === this.counted) return this.owed;
    this.counted = pictures;
    let now = 0,
      most = 0;
    for (let i = 0; i <= prepasses.length; i++) {
      const p = i ? prepasses[i - 1] : passes.shadow;
      if (!p) continue;
      if (p.calls) {
        if (ran[i] !== pictures - 1) now += p.triangles;
        ran[i] = pictures;
      } else if (pictures - ran[i] < 24) most = Math.max(most, p.lastTriangles);
    }
    return (this.owed = Math.max(0, most - now));
  }
  /** Nothing has happened since the last choice: then it holds. What one looks at does not change while one looks. */
  rests(camera, bias) {
    const { ctx } = this;
    if (flags.still || camera !== ctx.camera) return false; // a twin of the stage may be asked on behalf of another eye (the small globe)
    const was = (this.was ??= { at: new Vector3(1e9, 0, 0), look: new Quaternion(), focus: 0, key: 0, over: 0 }),
      { position: p, quaternion: q } = camera,
      focus = Math.max(0.1, ctx.engine.view.focus),
      limit = ctx.quality.s.triangles;
    let key = Math.round(bias * 1e3) + limit,
      same = true;
    for (const h of this.pieces.values()) {
      key = (Math.imul(key, 31) + (h.hidden ? 1 : 0) + (h.force == null ? 0 : h.force * 2 + 2) + (h.geos[2] ? 8 : 0)) | 0;
      if (h.def.static && h.shown !== h.want) same = false;
    }
    was.over = Math.max(0, was.over + (ctx.engine.stats.triangles > limit * 1.15 ? 1 : -0.4));
    if (
      same &&
      key === was.key &&
      !ctx.systems?.camera?.pilot?.path &&
      !(this.aim?.arrived < 1) &&
      was.over < 90 &&
      p.distanceTo(was.at) < 0.015 * Math.max(0.3, focus) &&
      Math.abs(q.dot(was.look)) > 0.99995 &&
      Math.abs(focus - was.focus) < 0.03 * focus
    )
      return true;
    was.at.copy(p);
    was.look.copy(q);
    was.focus = focus;
    was.key = key;
    was.over = 0;
    return false;
  }
  /** What the visitor flies to, or stands before since he flew there, and how things will look from where the camera will stand. A film is a row of such flights, from one shot to the next. */
  heading(camera) {
    const p = this.ctx.systems?.camera?.pilot;
    if (!p) return null;
    const a = (this.aim ??= {
        pilot: p,
        way: null,
        end: null,
        of: null,
        piece: null,
        last: null,
        at: new Vector3(),
        dist: 0,
        cam: new PerspectiveCamera(),
        then: new Sight(),
        arrived: 0,
        since: 0,
        from: new Vector3(),
        look: new Quaternion(),
        span: 0,
        pace: 0,
        step: new Vector3(),
        flies: false,
        ends: false,
      }),
      way = p.path,
      of = goalOf(this.ctx),
      was = a.piece,
      e = way && (way.keys ? way.keys[Math.min(way.next, way.keys.length - 1)] : way.end);
    if (e && e !== a.end) {
      // setting off. The picture there is taken wider: at the end of its way the camera may still climb over a roof, and paper on the screen moves its middle. In a film it does neither
      const c = a.cam,
        f = Math.max(0.1, e.d - (e.near || 0) - (e.follow ? 0.6 * Math.min(e.follow.r ?? 0, e.d) : 0));
      c.position
        .copy(dirOf(e.az, e.el, a.at))
        .multiplyScalar(e.d)
        .add(e.T);
      c.fov = (Math.atan(e.tan * (way.keys ? 1.06 : 1.2)) * 360) / Math.PI;
      c.aspect = camera.aspect;
      c.near = 0.03;
      c.far = 60;
      c.lookAt(e.T);
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      c.userData.aperture = (e.iris ?? 1) * Math.min(1, 0.9 / Math.sqrt(Math.max(0.12, f)));
      a.then.look(this.ctx, c, f);
      a.piece = of ? (this.pieces.get(of.piece) ?? null) : this.standing(e.T, e.d);
      a.at.copy(e.T);
      a.dist = e.d;
    } else if (!way && of && of !== a.of) {
      // in calm mode one is simply there
      a.piece = this.pieces.get(of.piece) ?? null;
      a.at.copy(p.T.x);
      a.dist = p.d;
    } else if (!way && !of && a.piece && (p.T.x.distanceTo(a.at) > 0.4 * a.dist || p.d > 1.35 * a.dist)) a.piece = null; // the visitor has moved on by hand
    if (was && was !== a.piece) a.last = was;
    // The way may be over and the camera still on it, because a post of the gate has held it back: it goes on to where it wanted to be
    a.pace = Math.max(camera.position.distanceTo(a.step) / p.d, a.pace * 0.85);
    a.step.copy(camera.position);
    if (way) a.since = 0;
    a.flies = !!way && !way.keys;
    a.ends = a.flies && way.length - way.t < 0.12;
    const late = !way && a.soon && !a.way.keys && p.strain > 0.1 && a.pace > 0.002 && a.since++ < 120;
    // arrived: 0 underway, 1 coming to rest, 2 the visitor goes on by hand. Below 0: suddenly here, as in calm mode while the eyes are closed, and there are a few pictures left to choose in
    if (way || late) a.arrived = 0;
    else if (a.soon) this.land(camera);
    else if (a.way || of !== a.of) a.arrived = -15;
    else if (a.arrived === 1 && a.since < 60) this.land(camera, a.since + 1);
    else if (a.arrived === 1 && (camera.position.distanceTo(a.from) > 0.08 * a.span || Math.abs(camera.quaternion.dot(a.look)) < 0.9994))
      a.arrived = 2;
    if (!late) a.way = way;
    a.end = e;
    a.of = of;
    a.there = !way && !late && !!p.follow;
    a.soon = late || (!!way && (!!way.keys || way.t > 0.3 * way.length || camera.position.distanceTo(a.cam.position) < 8));
    return a;
  }
  land(camera, since = 0) {
    const { aim } = this;
    aim.arrived = 1;
    aim.since = since;
    aim.from.copy(camera.position);
    aim.look.copy(camera.quaternion);
    aim.span = aim.pilot.d;
  }
  /** The piece that stands at this place, if one looks at it from close by. */
  standing(T, d) {
    let best = null,
      least = 0;
    if (d > 3.4) return null;
    for (const h of this.pieces.values())
      if (h.def.static && !h.hidden)
        for (const b of h.parts) {
          const e = T.distanceTo(b.center) / b.radius - 1;
          if (e < least) {
            least = e;
            best = h;
          }
        }
    return best;
  }
  /** The detail that a piece deserves in one look at it, by those of its parts that are in the picture. s.share: how far down the line it stands when there is not enough for all, by the
   *  nearest and sharpest of these. Infinity: it is not in the picture. s.spare: it is a little too far away for its finest detail, but sharp. */
  deserves(h, s, bias) {
    const [near, far] = h.def.lod || [2.4, 11],
      more = flags.still || h.shown !== 2 ? 1 : 1.2,
      mid = far * bias * (flags.still || !(h.shown > 0) ? 1 : 1.04),
      whole = s.sees(h.sphere.center, h.sphere.radius);
    let seen = 0,
      any = 0,
      share = Infinity,
      spare = false; // what is fine stays so a little longer: a camera that rests on the line does not switch back and forth
    for (const b of h.parts) {
      const r = b.radius * 0.8,
        from = Math.max(0, s.eye.distanceTo(b.center) - r),
        blur = s.blur(from, from + 2 * r),
        sharp = blur < SOFT.fine * more,
        d = from > mid ? 0 : sharp && from < near * bias * more ? 2 : blur < SOFT.middle * more ? 1 : 0;
      if (d > any) any = d;
      if (!whole || !s.sees(b.center, b.radius)) continue;
      const e = (from / near) * (1 + blur * 60);
      if (e < share) share = e;
      if (d > seen) seen = d;
      if (sharp && from < near * SPARE * more) spare = true;
    }
    s.spare = spare;
    s.share = share;
    return share < Infinity ? seen : any; // out of sight it costs nothing to be ready
  }
  /** Who gets which detail. The piece the visitor has come for has its finest one before the camera is there, and keeps it: whatever else is in the picture, it is the last to
   *  change. Its neighbours take on underway what they will need on arrival, and what the visitor leaves behind stays fine while it is in the picture. If all this is too much,
   *  those behind wait at the next detail, the farthest and softest first. That is settled underway: once the camera has arrived nothing changes any more unless it must, or the
   *  visitor goes on. */
  choose(camera, bias) {
    const { quality } = this.ctx,
      line = (this.line ??= []),
      limit = flags.still ? Infinity : (quality?.s.triangles ?? Infinity),
      aim = camera === this.ctx.camera ? this.heading(camera) : null,
      goal = aim?.piece ?? null,
      s = sight(this.ctx, camera),
      { frustum } = s;
    let n = 0,
      sum = 0;
    const soon = aim?.soon ? aim.then : null,
      next = soon?.frustum ?? null,
      held = aim?.arrived === 1; // soon: from the desk nobody would see it yet
    for (const h of this.pieces.values()) {
      if (!h.def.static) continue;
      let d = this.deserves(h, s, bias);
      h.share = s.share;
      h.spare = s.spare;
      const here = h.share < Infinity;
      if (soon) {
        const q = this.deserves(h, soon, bias);
        if (soon.share < Infinity) {
          d = Math.max(d, q);
          h.share = Math.min(h.share, soon.share);
          h.spare = soon.spare;
        }
      }
      if (h === aim?.last) {
        if (here && h.shown === 2) d = 2;
        else aim.last = null;
      }
      // who only now comes into the picture at its edge is served last
      if (held && here && h.shown >= 0 && !h.late) {
        d = h.shown;
        if (!h.here) h.share += 50;
      }
      if (aim) {
        h.late = false;
        h.here = here;
        if (h.pause > 0 && !aim.flies) h.pause--;
        h.waits = h.pause > 0 && !(aim.ends && h.pause <= PAUSE);
        if (h.waits && here && d > h.shown && h.shown >= 0) d = h.shown;
      }
      if (h === goal && (soon || !aim.way)) {
        d = 2;
        h.share = -1;
      }
      h.due = d;
      h.want = h.hidden ? -1 : (h.force ?? d);
      if (h.want === 2 && !h.geos[2]) h.want = 1;
      if (h.want < 0 || !(h.share < Infinity)) continue; // out of sight it costs nothing
      sum += cost(h, h.want, frustum, next);
      let i = n++;
      while (i > 0 && line[i - 1].share > h.share) {
        line[i] = line[i - 1];
        i--;
      }
      line[i] = h;
    }
    // The first one waits with his finest detail where that would fill the frame while the desk is still in it, until the camera is through the glass: the roof of the Dome may clear at
    // any moment, and then a hall full of people comes on top
    const before = this.ctx.engine?.view?.inside === false; // the small globe has a stage of its own (eggs/globelet/cast.js), which knows no glass
    if (n && before && line[0].shown < 2 && this.others + cost(line[0], 2, frustum, next) > limit * 0.8)
      sum += lower(line[0], 2, frustum, next);
    // The camera arrives with what the budget allows. Once it is there it may draw on a reserve, for a rabbit that comes along or whatever else nobody could foresee. up: how much may be
    // spent for somebody to take on more than he has
    const there = held || !!aim?.there,
      flying = aim?.way && !aim.way.keys,
      most = limit * (there ? 1.12 : flying && !before ? 1.06 : 1), // before the glass the desk is in the picture as well, and the land comes in a rush
      room = Math.max(60e3, most - this.others),
      up = Math.min(room * (there ? 0.7 : 0.94), Math.max(60e3, most - this.peak));
    for (let i = n - 1; i > 0 && sum > (line[i].shown < 2 ? up : room); i--) sum += lower(line[i], 2, frustum, next);
    for (let i = n - 1; i > 0 && sum > (line[i].shown < 1 ? up : room); i--)
      if (line[i].share > 2.2) sum += lower(line[i], 1, frustum, next);
    for (let i = n - 1; i > 0 && sum > room * 1.02; i--) sum += lower(line[i], 1, frustum, next); // only now what is near and sharp loses its shape
    // Or there is something left. Then whoever is sharp and only a little too far away shows his finest detail as well, the reeds beside the pine one has come for, as long as the frame stays well below its limit
    if (aim && !held)
      for (let i = 1; i < n; i++) {
        const h = line[i];
        if (!h.spare || h.waits || h.want !== 1 || h.force != null || !h.geos[2]) continue;
        const more = cost(h, 2, frustum, next) - cost(h, 1, frustum, next);
        if (sum + more < (h.shown === 2 ? limit * 0.9 - this.others : limit * 0.8 - this.peak)) {
          h.want = 2;
          sum += more;
        }
      }
    // what this picture costs
    if (next) {
      sum = 0;
      for (let i = 0; i < n; i++) if (line[i].here) sum += cost(line[i], line[i].want, frustum);
    }
    this.spent = sum;
    if (aim && !aim.way && aim.arrived < 1 && ++aim.arrived > 0) this.land(camera);
    for (const h of this.pieces.values()) {
      if (!h.def.static || h.shown === h.want) continue;
      if (aim) h.pause = h.want < h.shown && (h.want < h.due || h.spare) ? (aim.ends ? 2 : 1) * PAUSE : 0;
      h.shown = h.want; // given up at the very end of the way: then it is not asked again
      for (let i = 0; i < 3; i++) if (h.meshes[i]) h.meshes[i].visible = i === h.want;
    }
  }
  get(id) {
    return this.pieces.get(id);
  }
}
