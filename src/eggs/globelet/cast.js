import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Vector2, Vector3 } from 'three';
import { LAYER } from '../../core/layers.js';
import { GROUND, GROUND_R, WAY } from '../../core/layout.js';
import { riverField } from '../../core/heightfield.js';
import { ROOM } from './place.js';

// Who plays in the little world. There are two casts.
//
//   small   most of the time: the plain bodies that throw the shadows of the big world (every piece of the stage in one mesh,
//           every tree in another), the mountains that the river mirrors, a coarse copy of the snow, the animals at their
//           simplest, the roof of the Dome, the sky, the flakes. They stand on a layer of their own that only the little camera
//           sees; while the ball is no larger than a button, those of them who could not be made out anyway stay away.
//   whole   for the last steps, before the camera passes through the glass: the big world itself, each thing in the detail
//           that its distance from the little camera asks for, just as the big camera will find it a moment later.
//
// And there is a curtain: from close by, the visitor sees nothing but the inside of the booth, so nothing else need be drawn.
// Whatever is shown or put away is noted, and put back as soon as the picture is taken.
//
// Nobody has to sign up for this. A mesh called "camp:1" is a piece in its middle detail or a creature, whatever else a piece keeps
// moving is called "camp:life", and watch() learns by looking which of those are there when the piece is seen from the desk.
export const LITTLE = 5,
  TINY = 6, //  two three.js layers nobody else uses
  LIGHT = 7; // and one for the sun alone

const drawable = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && o.geometry;
const levelled = (n) => n.charCodeAt(n.length - 2) === 58; // "hawk:0"
/** What the big camera sees only from under the glass. */
const INDOORS = [
  'bubble',
  'glass-inside',
  'snow-near',
  'snow-lying',
  'vapour:near',
  'spruce-sprays',
  'globelet-glass',
  'globelet-base',
  'globelet-brass',
  'globelet-shade',
  'globelet:foot',
  'globelet:inside',
  'globelet:glass',
];
/** And what is replaced by something simpler, or too fine to be seen, in the small picture. */
const ABSENT = new Set([...INDOORS, 'ground', 'rockies', 'rockies-far', 'stubble', 'trees']);
/** All there is to see of the world in a ball of a few dozen pixels, besides land and houses. */
const PLAIN = new Set(['sky-dome', 'stars', 'moon', 'snow-far', 'river', 'clouds', 'roof:frosted', 'roof:clear', 'wheel:turning']);
/** Too wide to be told from its bounds that it lies behind the curtain. */
const WIDE = new Set([
  'sky-dome',
  'stars',
  'star-figures',
  'moon',
  'rockies',
  'rockies-far',
  'clouds',
  'trees',
  'spruce-sprays',
  'stubble',
  'river',
  'paving:0',
  'paving:1',
  'paving:2',
  'ground',
  'snow-far',
  'vapour',
  'vapour:near',
  'fireworks',
]);

/** The snow with far fewer triangles: all points in one cell of a grid move into one of them, in smaller cells along the rivers.
 *  The attributes are shared. A few milliseconds at a time: it is made while the visitor looks at something else. */
async function coarser(g) {
  let t0 = performance.now();
  const pause = async () => {
    if (performance.now() - t0 < 5) return;
    await new Promise((f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 300 }) : setTimeout(f, 30)));
    t0 = performance.now();
  };
  const p = g.attributes.position,
    n = p.count,
    idx = g.index.array,
    best = new Map(),
    into = new Int32Array(n),
    miss = new Float32Array(n),
    key = new Int32Array(n),
    out = [],
    known = new Set();
  for (let i = 0; i < n; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      r = Math.hypot(x, z),
      rim = r > GROUND_R - 0.12,
      shore = Math.abs(riverField(x, z)) < 0.55,
      c = shore ? 0.2 : 0.36;
    const a = Math.round(x / c),
      b = Math.round(z / c),
      k = (key[i] = (((a + 64) * 128 + b + 64) * 32 + (rim ? 16 + Math.round(y / 0.45) : 31)) * 2 + +shore);
    miss[i] = rim ? -r : Math.hypot(x - a * c, z - b * c);
    const q = best.get(k);
    if (q === undefined || miss[i] < miss[q]) best.set(k, i); // against the glass the outermost point stays, or a gap would open there
    if (i % 1024 === 1023) await pause();
  }
  for (let i = 0; i < n; i++) into[i] = best.get(key[i]);
  for (let t = 0; t < idx.length; t += 3) {
    const a = into[idx[t]],
      b = into[idx[t + 1]],
      c = into[idx[t + 2]];
    if (a === b || b === c || a === c) continue;
    const lo = Math.min(a, b, c),
      hi = Math.max(a, b, c),
      k = (lo * n + (a + b + c - lo - hi)) * n + hi;
    if (known.has(k)) continue;
    known.add(k);
    out.push(a, b, c);
    if (t % 3072 === 3069) await pause();
  }
  const s = new BufferGeometry();
  for (const k in g.attributes) s.setAttribute(k, g.attributes[k]);
  s.setIndex(new BufferAttribute(n < 65536 ? new Uint16Array(out) : new Uint32Array(out), 1));
  s.boundingSphere = g.boundingSphere;
  return s;
}

/** Throw the index away, but not the points: they belong to the big world. */
const scrap = (g) => {
  if (!g) return;
  for (const k of Object.keys(g.attributes)) g.deleteAttribute(k);
  g.dispose();
};

/** The corners of a flat pane, and of what is left of it. */
const PANE = new Float64Array(36),
  REST = new Float64Array(36);
/** Cut a pane of n corners along a plane through the eye, and keep the side where ax + by + cz > 0. Returns how many corners it has now. */
function cut(from, n, to, a, b, c) {
  let m = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const p = i * 3,
      q = j * 3,
      s = a * from[p] + b * from[p + 1] + c * from[p + 2],
      r = a * from[q] + b * from[q + 1] + c * from[q + 2],
      t = r / (r - s);
    if (s > 0 !== r > 0) {
      for (let k = 0; k < 3; k++) to[m * 3 + k] = from[q + k] + (from[p + k] - from[q + k]) * t;
      m++;
    }
    if (s > 0) {
      for (let k = 0; k < 3; k++) to[m * 3 + k] = from[p + k];
      m++;
    }
  }
  return m;
}

/** Changes of `visible` that can be undone. Allocates nothing once it has grown. */
class Notes {
  constructor() {
    this.whom = [];
    this.how = [];
    this.n = 0;
  }
  set(o, visible) {
    if (!o || o.visible === visible) return;
    this.whom[this.n] = o;
    this.how[this.n++] = o.visible;
    o.visible = visible;
  }
  strike() {
    while (this.n) {
      this.n--;
      this.whom[this.n].visible = this.how[this.n];
      this.whom[this.n] = null;
    }
  }
}

export class Cast {
  /** frame: the booth in the world, a Matrix4. id: the piece it is part of. */
  constructor(ctx, frame, id) {
    this.ctx = ctx;
    this.booth = id;
    this.inward = frame.clone().invert();
    this.lows = [];
    this.all = [];
    this.movers = []; // what moves about a piece of the stage: { mesh, piece, always }
    this.shades = []; // the shadows of whoever moves
    this.always = new WeakSet();
    this.kids = -1;
    this.notes = new Notes();
    this.drawn = new Notes();
    this.v = new Vector3();
    this.levels = new Int8Array(0);
    this.shown = [];
    this.rest = 2.4e5;
    this.dark = 0; // what the shadows of the whole land have cost, when they were last made for the small globe
    this.room = new Matrix4();
    this.half = new Vector2();
    const own = (name) => {
      const m = new Mesh(new BufferGeometry(), ctx.mat.kit);
      m.name = `little:${name}`;
      m.matrixAutoUpdate = m.frustumCulled = false;
      m.receiveShadow = true;
      m.layers.set(LITTLE);
      m.layers.enable(TINY);
      m.visible = false;
      ctx.scene.add(m);
      return m;
    };
    this.own = [this.things, this.trees, this.peaks, this.land] = ['things', 'trees', 'peaks', 'land'].map(own);
  }
  /** Find out who there is. Cheap while nobody has joined or left. */
  gather() {
    const { ctx, lows, own, all, movers, shades } = this,
      { scene, stage, engine } = ctx,
      wide = engine.casters?.wide;
    if (this.kids === scene.children.length && this.things.geometry === wide?.geometry) return;
    this.kids = scene.children.length;
    const names = new Map();
    for (const o of scene.children) if (o.name && !names.has(o.name)) names.set(o.name, o);
    const get = (name) => names.get(name),
      lend = (m, from) => {
        if (!from) return;
        m.geometry = from.geometry;
        m.material = from.material;
        m.visible = true;
      };
    lend(this.things, wide);
    lend(this.trees, get('trees:shadow'));
    lend(this.peaks, get('rockies-reflection'));
    const ground = get('ground');
    lend(this.land, ground);
    if (ground && this.ground !== ground.geometry) {
      const g = (this.ground = ground.geometry);
      scrap(this.plain);
      this.plain = null;
      coarser(g).then((c) => {
        if (this.gone || this.ground !== g) scrap(c);
        else this.land.geometry = this.plain = c;
      });
    }
    if (this.plain) this.land.geometry = this.plain;
    this.banks = [get('mirror:near'), get('mirror:trees')];
    this.far = get('rockies-far');
    this.far?.layers.enable(LITTLE);
    this.near = get('rockies');
    this.stubble = get('stubble');
    this.indoors = scene.children.filter((o) => INDOORS.includes(o.name));
    this.grove = engine.updaters.find((q) => q.items && q.batch);
    this.paving = [0, 1, 2].map((d) => get(`paving:${d}`));
    lows.length = all.length = movers.length = shades.length = 0;
    const groups = new Map(),
      low = (mesh, kin) => {
        if (mesh) {
          mesh.layers.enable(LITTLE);
          lows.push({ mesh, kin });
        }
      };
    // these are not in the one mesh
    for (const h of stage.pieces.values()) {
      groups.set(h.group, h);
      if (h.def.static && !(h.geos[0] && h.geos[1] && h.def.shadow !== false)) low(h.meshes[0], Object.values(h.meshes));
    }
    low(this.paving[0], this.paving);
    const pieceOf = (o) => {
      for (let q = o; q && q !== scene; q = q.parent) if (groups.has(q)) return groups.get(q);
      return stage.pieces.get(o.name.split(':')[0]);
    };
    scene.traverse((o) => {
      if (o.name.endsWith(':shadow') && o.name !== 'trees:shadow') shades.push(o);
      if (!drawable(o) || !o.layers.isEnabled(LAYER.MAIN) || own.includes(o)) return;
      const piece = pieceOf(o),
        steps = levelled(o.name);
      if (!INDOORS.includes(o.name)) all.push({ o, parts: piece && steps && o.parent === scene ? piece.parts : null });
      if (ABSENT.has(o.name) || this.paving.includes(o)) return;
      if (steps) {
        // a creature, or what stands on the floor of the Dome, in up to three levels of detail
        if (o.parent !== scene) {
          if (o.name.endsWith(':0')) low(o, o.parent.children);
        } else if (!piece && o.name.endsWith(':0')) low(o, [0, 1, 2].map((d) => get(o.name.slice(0, -1) + d)).filter(Boolean));
        return;
      }
      if (piece) movers.push({ mesh: o, piece });
      if (!piece || this.always.has(o)) {
        o.layers.enable(LITTLE);
        if (PLAIN.has(o.name)) o.layers.enable(TINY);
      }
    });
    engine.sun.layers.enable(LITTLE);
    engine.sun.layers.enable(TINY);
    engine.sun.layers.enable(LIGHT);
  }
  /** Now and then, while the visitor is somewhere else: who of those that move is there although the piece is seen from afar? The wheel turns, the lift climbs the Tower. */
  watch() {
    for (const { mesh, piece } of this.movers) {
      if (piece.shown !== 0 || !mesh.visible || this.always.has(mesh)) continue;
      this.always.add(mesh);
      mesh.layers.enable(LITTLE);
      if (PLAIN.has(mesh.name)) mesh.layers.enable(TINY);
    }
  }
  strike() {
    this.notes.strike();
    const { grove, levels, shown } = this;
    if (this.staged) {
      this.staged = false;
      let i = 0;
      for (const h of this.ctx.stage.pieces.values()) {
        const d = shown[i++];
        if (h.shown === d) continue;
        h.shown = h.want = d;
        for (let k = 0; k < 3; k++) if (h.meshes[k]) h.meshes[k].visible = k === d;
      }
    }
    if (!this.moved) return;
    this.moved = false;
    grove.items.forEach((t, i) => {
      if (levels[i] === t.shown) return;
      grove.batch.setVisibleAt(t.slot, t.shown !== 2);
      if (t.shown !== 2) grove.batch.setGeometryIdAt(t.slot, t.ids[t.shown]);
    });
  }
  /** Whoever is on stage in any detail comes in the simplest. large: the picture is large enough for the mountains as they look from the desk. */
  small(large) {
    this.notes.set(this.far, large);
    this.notes.set(this.peaks, !large);
    this.#across();
    for (const { mesh, kin } of this.lows) {
      if (mesh.visible) continue;
      for (const k of kin)
        if (k && k !== mesh && k.visible && levelled(k.name) && k.layers.isEnabled(LAYER.MAIN)) {
          this.notes.set(mesh, true);
          break;
        }
    }
  }
  /** Only the shadows of what stands still. */
  still() {
    for (const m of this.shades) this.notes.set(m, false);
  }
  /** Seen from as far as the desk, the river shows the Dome, and what stands on the near bank keeps out of the way (land/river.system.js). */
  #across() {
    for (const m of this.banks) this.notes.set(m, false);
  }
  /** The world as it looks to `eye`: here are the rules by which each author chooses his level of detail. */
  whole(eye) {
    const { ctx, notes, grove } = this,
      p = eye.position,
      bias = ctx.quality.s.lodBias,
      pick = (list, d) => {
        for (let i = 0; i < 3; i++) notes.set(list[i], i === d);
      };
    this.#pieces(eye);
    let near = 1e3;
    for (const [x, z] of WAY) near = Math.min(near, Math.hypot(x - p.x, GROUND - p.y, z - p.z));
    pick(this.paving, near < 2.1 * bias ? 2 : near < 12 * bias ? 1 : 0);
    notes.set(this.near, false);
    notes.set(this.far, true);
    notes.set(this.stubble, p.length() < 9 + 13 * bias);
    this.#across();
    for (const o of this.indoors) notes.set(o, false);
    // whoever moves about a piece goes home when it is as plain as it is from the desk, where they are part of it
    for (const { mesh, piece } of this.movers) if (piece.want === 0 && !this.always.has(mesh)) notes.set(mesh, false);
    for (const { mesh, kin } of this.lows)
      if (kin === mesh.parent?.children) {
        let on = false;
        for (const k of kin)
          if (k.visible && levelled(k.name) && k.layers.isEnabled(LAYER.MAIN)) {
            on = true;
            notes.set(k, false);
          }
        if (on) notes.set(mesh, true);
      }
    if (!grove?.batch) return;
    if (this.levels.length !== grove.items.length) this.levels = new Int8Array(grove.items.length);
    this.moved = true;
    for (let i = 0; i < grove.items.length; i++) {
      const t = grove.items[i],
        far = Math.max(0, p.distanceTo(t.centre) - t.radius * 0.8) / bias,
        d = far < t.mid ? 1 : 0;
      this.levels[i] = d;
      if (d === t.shown) continue;
      if (t.mesh) notes.set(t.mesh, false);
      grove.batch.setVisibleAt(t.slot, true);
      grove.batch.setGeometryIdAt(t.slot, t.ids[d]);
    }
  }

  /** What stands on the stage has a budget as well. So the stage itself is asked, on behalf of another eye: a twin of it, with the same pieces but a purse of its own. */
  #pieces(eye) {
    const { stage, quality } = this.ctx,
      { shown } = this,
      shop = stage.get(this.booth),
      force = shop?.force;
    let i = 0;
    for (const h of stage.pieces.values()) shown[i++] = h.shown;
    const twin = (this.twin ??= Object.assign(Object.create(stage), {
      line: [],
      updaters: [],
      ctx: { quality, engine: { view: { focus: 8 }, stats: { triangles: 0 } } },
    }));
    twin.others = this.rest;
    twin.spent = Infinity;
    twin.ctx.engine.view.focus = Math.max(1, eye.position.length() - 8.3); // the rig looks at the glass from there
    if (shop) shop.force = null;
    twin.update(0, 0, eye, quality.s.lodBias);
    if (shop) shop.force = force;
    this.staged = true; // the booth is held in fine detail only for who stands before it
  }
  /** After such a picture of so many triangles: what everything but the pieces will cost before the big globe. The table and the shadows are not in the little picture. */
  reckon(triangles) {
    const { shadow, room } = this.ctx.engine.stats.passes;
    this.rest = Math.max(0, triangles - this.twin.spent) + Math.max(shadow.lastTriangles, this.dark) + room.lastTriangles;
  }
  /** The visitor has gone through. The stage goes on with the detail he saw last: its own reckoning still contains the little picture, and it would save where nothing need be saved. */
  settle() {
    const { stage } = this.ctx;
    if (this.twin) {
      stage.others = this.rest;
      stage.spent = Infinity;
    }
  }

  // ---- the curtain -------------------------------------------------------------------------------------------------------
  /** How far one can see from here at most, if there is nothing but the booth in the picture. Infinity where one looks past it, out at its sides, or down to the snow before it. */
  #reach(camera) {
    const { v, room, half } = this,
      P = camera.projectionMatrix.elements,
      { wide, deep, cloth, sill, eave, ridge } = ROOM;
    half.set(1.03 / P[0], 1.03 / P[5]);
    room.multiplyMatrices(this.inward, camera.matrixWorld);
    const { x, y, z } = v.setFromMatrixPosition(room),
      outside = z > deep; // the camera, as the booth sees it
    if (z < -0.1 || y > eave || (!outside && Math.abs(x) > wide)) return Infinity;
    if (outside)
      for (let i = 0; i < 4; i++) {
        // the four corners of the picture have to lie in its front: between the posts, above the ground, and under the ridge of the roof
        v.set(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, -1).transformDirection(room);
        const t = (deep - z) / v.z;
        if (v.z >= 0 || Math.abs(x + t * v.x) > wide || y + t * v.y < 0.02 || y - (z * v.y) / v.z > ridge) return Infinity;
      }
    room.invert(); // the booth, as the camera sees it
    for (let s = -1; s < 2; s += 2) if (this.#shows(s * wide, s * wide, sill, eave, cloth, deep)) return Infinity; // the canvas ends before the posts, and one sees out between them
    if (!outside && this.#shows(-wide, wide, sill, eave, deep, deep)) return Infinity;
    return Math.hypot(Math.abs(x) + wide, Math.max(y, 1 - y), Math.abs(z) + deep) + 0.02;
  }
  /** An opening of the booth, less what lies beyond each edge of the picture. Is anything left of it? */
  #shows(x0, x1, y0, y1, z0, z1) {
    const {
      v,
      room,
      half: { x, y },
    } = this;
    for (let i = 0; i < 4; i++)
      v.set(i === 1 || i === 2 ? x1 : x0, i > 1 ? y1 : y0, i === 1 || i === 2 ? z1 : z0)
        .applyMatrix4(room)
        .toArray(PANE, i * 3);
    let n = cut(PANE, 4, REST, -1, 0, -x);
    n = cut(REST, n, PANE, 1, 0, -x);
    n = cut(PANE, n, REST, 0, -1, -y);
    return cut(REST, n, PANE, 0, 1, -y) > 0;
  }
  /** Put away what is hidden by the walls of the booth, for the next picture. */
  draw(camera) {
    const reach = (this.reach = this.#reach(camera));
    if (reach > 2) return false;
    for (const { o, parts } of this.all) {
      if (!o.visible) continue;
      if (WIDE.has(o.name)) {
        this.drawn.set(o, false);
        continue;
      }
      // a shore or a row of lamps is long: each step of it counts by itself
      if (parts?.length > 1) {
        let here = false;
        for (let i = 0; i < parts.length && !here; i++) here = parts[i].center.distanceTo(camera.position) - parts[i].radius <= reach;
        if (!here) this.drawn.set(o, false);
        continue;
      }
      const s = o.boundingSphere || o.geometry.boundingSphere;
      if (!s) continue;
      this.v.copy(s.center).applyMatrix4(o.matrixWorld);
      if (this.v.distanceTo(camera.position) - s.radius * o.matrixWorld.getMaxScaleOnAxis() > reach) this.drawn.set(o, false);
    }
    return true;
  }
  open() {
    this.drawn.strike();
  }

  dispose() {
    this.gone = true;
    this.strike();
    this.open();
    scrap(this.plain);
    for (const m of this.own) m.removeFromParent();
  }
}
