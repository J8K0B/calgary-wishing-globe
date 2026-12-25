import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Vector2, Vector3 } from 'three';
import { LAYER } from '../../core/layers.js';
import { APPROACH, GROUND, GROUND_R, LAKE } from '../../core/layout.js';
import { lerp } from '../../core/random.js';

// Who plays in the little world. There are two casts.
//
//   small   most of the time: the plain bodies that throw the shadows of the big world (every piece of the stage in one mesh,
//           every tree in another), the mountain that the lake mirrors, a coarse copy of the snow, the animals at their
//           simplest, the sky, the flakes. They stand on a layer of their own that only the little camera sees; while the ball is
//           no larger than a button, those of them who could not be made out anyway stay away.
//   whole   for the last steps, before the camera passes through the glass: the big world itself, each thing in the detail
//           that its distance from the little camera asks for, just as the big camera will find it a moment later.
//
// And there is a curtain: from close by, the visitor sees nothing but the inside of the stall, so nothing else need be drawn.
// Whatever is shown or put away is noted, and put back as soon as the picture is taken.
export const LITTLE = 5,
  TINY = 6; // two three.js layers nobody else uses

const drawable = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && o.geometry;
const levelled = (n) => n.charCodeAt(n.length - 2) === 58; // "sheep:0"
/** What the big camera sees only from under the glass. */
const INDOORS = [
  'bubble',
  'glass-inside',
  'snow-near',
  'snow-lying',
  'pine-tufts',
  'cedar-sprays',
  'trail-lanterns:near',
  'trail-lanterns:far',
  'globelet-glass',
  'globelet-base',
  'globelet-brass',
  'globelet-shade',
];
/** And what is replaced by something simpler, or too fine to be seen, in the small picture. */
const ABSENT = new Set([...INDOORS, 'ground', 'fuji', 'fuji-far', 'stubble', 'flock:humps', 'trees']);
/** All there is to see of the world in a ball of a few dozen pixels, besides land and houses. */
const PLAIN = new Set(['sky-dome', 'stars', 'moon', 'snow-far', 'lake', 'clouds', 'cap-cloud']);
/** The room under the roof of the stall, in its own measure: half its width, half its depth, the edge of the boards at its sides, and the eaves, half their distance and their height. */
const ROOM = { wide: 0.455, deep: 0.262, boards: 0.371, eaves: 0.628, high: 0.703 };
/** Too wide to be told from its bounds that it lies behind the curtain. */
const WIDE = new Set([
  'sky-dome',
  'stars',
  'star-figures',
  'moon',
  'fuji',
  'fuji-far',
  'clouds',
  'cap-cloud',
  'cranes',
  'trees',
  'pine-tufts',
  'cedar-sprays',
  'stubble',
  'lake',
  'paving:0',
  'paving:1',
  'paving:2',
  'trail-sparks',
  'trail-lanterns:near',
  'trail-lanterns:far',
  'flock:humps',
  'flock:shade',
  'ground',
  'snow-far',
  'rack:own',
  'bamboo:0',
  'bamboo:1',
  'bamboo:2',
]);

/** The snow with far fewer triangles: all points in one cell of a grid move into one of them, in smaller cells round the lake.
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
      shore = Math.hypot((x - LAKE.x) / (LAKE.rx + 0.7), (z - LAKE.z) / (LAKE.rz + 0.7)) < 1,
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
  constructor(ctx) {
    this.ctx = ctx;
    this.lows = [];
    this.all = [];
    this.kids = -1;
    this.notes = new Notes();
    this.drawn = new Notes();
    this.v = new Vector3();
    this.levels = new Int8Array(0);
    this.shown = [];
    this.rest = 2.4e5;
    this.room = new Matrix4();
    this.half = new Vector2();
    this.inward = null;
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
    this.own = [this.things, this.trees, this.fuji, this.land] = ['things', 'trees', 'fuji', 'land'].map(own);
  }
  /** Find out who there is. Cheap while nobody has joined or left. */
  gather() {
    const { ctx, lows, own, all } = this,
      { scene, stage, engine } = ctx,
      wide = engine.casters?.wide;
    if (this.kids === scene.children.length && this.things.geometry === wide?.geometry) return;
    this.kids = scene.children.length;
    const get = (name) => scene.children.find((o) => o.name === name),
      lend = (m, from) => {
        if (!from) return;
        m.geometry = from.geometry;
        m.material = from.material;
        m.visible = true;
      };
    lend(this.things, wide);
    lend(this.trees, get('trees:shadow'));
    lend(this.fuji, get('fuji-reflection'));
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
    this.bank = get('lake-far-bank');
    this.far = get('fuji-far');
    this.far?.layers.enable(LITTLE);
    this.near = get('fuji');
    this.stubble = get('stubble');
    this.indoors = scene.children.filter((o) => INDOORS.includes(o.name));
    this.grove = engine.updaters.find((q) => q.items && q.batch);
    this.paving = [0, 1, 2].map((d) => get(`paving:${d}`));
    this.goods = [];
    lows.length = all.length = 0;
    const groups = new Set(),
      names = new Set(),
      low = (mesh, kin) => {
        if (mesh) {
          mesh.layers.enable(LITTLE);
          lows.push({ mesh, kin });
        }
      };
    // these are not in the one mesh
    for (const h of stage.pieces.values()) {
      groups.add(h.group);
      names.add(h.id);
      if (h.def.static && !(h.geos[0] && h.geos[1] && h.def.shadow !== false)) low(h.meshes[0], Object.values(h.meshes));
    }
    low(this.paving[0], this.paving);
    const inPiece = (o) => {
      for (let q = o; q && q !== scene; q = q.parent) if (groups.has(q)) return true;
      return names.has(o.name.split(':')[0]);
    };
    scene.traverse((o) => {
      if (!drawable(o) || !o.layers.isEnabled(LAYER.MAIN) || own.includes(o)) return;
      let stall = o.name.startsWith('stall') || o.name.startsWith('globelet');
      for (let q = o.parent; q && !stall; q = q.parent) stall = q.name === 'stall' || q.name === 'globelet';
      if (!stall) all.push(o);
      else if (!levelled(o.name)) this.goods.push(o);
      if (ABSENT.has(o.name) || this.paving.includes(o)) return;
      // a creature, in up to three levels of detail
      if (o.parent !== scene && levelled(o.name)) {
        if (o.name.endsWith(':0')) low(o, o.parent.children);
        return;
      }
      if (!levelled(o.name) && !inPiece(o)) {
        o.layers.enable(LITTLE);
        if (PLAIN.has(o.name)) o.layers.enable(TINY);
      }
    });
    engine.sun.layers.enable(LITTLE);
    engine.sun.layers.enable(TINY);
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
  /** Whoever is on stage in any detail comes in the simplest. large: the picture is large enough for the mountain as it looks from the desk. */
  small(large) {
    this.notes.set(this.far, large);
    this.notes.set(this.fuji, !large);
    if (!large) this.notes.set(this.bank, false); // a mountain in the lake is enough
    for (const { mesh, kin } of this.lows) {
      if (mesh.visible) continue;
      for (const k of kin)
        if (k && k !== mesh && k.visible && levelled(k.name) && k.layers.isEnabled(LAYER.MAIN)) {
          this.notes.set(mesh, true);
          break;
        }
    }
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
    for (const [x, z] of APPROACH) near = Math.min(near, Math.hypot(x - p.x, GROUND - p.y, z - p.z));
    pick(this.paving, near < 2.1 * bias ? 2 : near < 12 * bias ? 1 : 0);
    notes.set(this.near, false);
    notes.set(this.far, true);
    notes.set(this.stubble, p.length() < 9 + 13 * bias);
    for (const o of this.indoors) notes.set(o, false);
    for (const o of this.goods) notes.set(o, false);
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
      shop = stage.get('stall'),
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
    this.staged = true; // the stall is held in fine detail only for who stands before it
  }
  /** After such a picture of so many triangles: what everything but the pieces will cost before the big globe. The table and the shadows are not in the little picture. */
  reckon(triangles) {
    const { shadow, room } = this.ctx.engine.stats.passes;
    this.rest = Math.max(0, triangles - this.twin.spent) + shadow.lastTriangles + room.lastTriangles;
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
  /** How far one can see from here at most, if there is nothing but the stall in the picture. Infinity where one looks past it, out at its sides, or down to the snow before it. */
  #reach(camera) {
    const { v, room, half } = this,
      stall = this.ctx.stage.get('stall'),
      P = camera.projectionMatrix.elements,
      { wide, deep, boards, eaves, high } = ROOM;
    if (!stall) return Infinity;
    half.set(1.03 / P[0], 1.03 / P[5]);
    room.multiplyMatrices((this.inward ??= stall.matrix.clone().invert()), camera.matrixWorld);
    const { x, y, z } = v.setFromMatrixPosition(room),
      outside = z > deep; // the camera, as the stall sees it
    if (z < -0.2 || y > high || (!outside && Math.abs(x) > wide)) return Infinity;
    if (outside)
      for (let i = 0; i < 4; i++) {
        // the four corners of the picture have to lie in its front
        v.set(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, -1).transformDirection(room);
        const t = (deep - z) / v.z,
          a = Math.abs(x + t * v.x),
          b = y + t * v.y;
        if (v.z >= 0 || a > wide || b < 0.04 || b > 0.95 - 0.53 * a) return Infinity;
      }
    room.invert(); // the stall, as the camera sees it
    for (let s = -1; s < 2; s += 2)
      if (this.#shows(s * wide, s * wide, boards, lerp(y, high, (wide - s * x) / (eaves - s * x)), -deep, deep)) return Infinity; // one sees out between the boards and the eaves
    if (!outside && this.#shows(-wide, wide, 0.25, high, deep, deep)) return Infinity;
    return Math.hypot(Math.abs(x) + wide, Math.max(y, 1 - y), Math.abs(z) + deep) + 0.02;
  }
  /** An opening of the stall, less what lies beyond each edge of the picture. Is anything left of it? */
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
  /** Put away what is hidden by the walls of the stall, for the next picture. */
  draw(camera) {
    const reach = (this.reach = this.#reach(camera));
    if (reach > 2) return false;
    for (const o of this.all) {
      if (!o.visible) continue;
      if (WIDE.has(o.name)) {
        this.drawn.set(o, false);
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
