// The workshop: geometry is made in web workers, so the page stays with the visitor.
//
//   const works = new Works(ctx)            main.js opens it. In the harness, without workers, or if it fails, everything is built on the page as before
//   works.take('horse', 1)                  a finished geometry, or null (rig.js asks when an animal is born)
//   works.has('flock')                      is everything there that a system will ask for? await works.ready('flock') waits for it (context.js builds other things first)
//   await works.finest()                    the finest detail of every piece and animal, nearest first; one arrives per frame, uploaded before it can be seen
//   works.sources.push(grove)               more that it can finish: pending() lists { id, centre, recipe }, finish(it, geometry) puts one in its place and returns its mesh
//   works.close()
//
//   worker.js  the door    bench.js  what a worker does    models.js  who sculpts which animal
//   programs.js, rehearsal.js   the other half of a smooth start: nothing is drawn before its program is ready
import { BufferAttribute, BufferGeometry, Box3, Sphere, Vector3 } from 'three';
import { MODELS } from './models.js';

const nextFrame = () => new Promise((r) => (document.hidden ? setTimeout(r, 16) : requestAnimationFrame(() => r())));
const PATIENCE = 8000; // longer than this nobody waits for a worker

function unpack({ name, attributes, index, box, ball }) {
  const g = new BufferGeometry();
  g.name = name;
  for (const [id, array, size, normalized] of attributes) g.setAttribute(id, new BufferAttribute(array, size, normalized));
  g.setIndex(new BufferAttribute(index, 1));
  g.boundingBox = new Box3(new Vector3(...box[0]), new Vector3(...box[1]));
  g.boundingSphere = new Sphere(new Vector3(...ball), ball[3]);
  return g;
}

/** How many workers this machine can spare: it still has to draw, and a telephone has to stay cool. */
export function hands() {
  const n = navigator.hardwareConcurrency || 2;
  return Math.max(1, Math.min(n - 2, matchMedia('(pointer: coarse)').matches ? 2 : 3));
}

export class Works {
  constructor(ctx, n = hands()) {
    this.ctx = ctx;
    this.team = [];
    this.sources = [];
    this.shelf = new Map();
    this.planned = new Map();
    this.orders = new Map();
    this.serial = 0;
    this.refused = new Set();
    this.taken = new Set();
    this.log = [];
    for (const [id, M] of Object.entries(MODELS))
      if (M.early)
        for (const d of M.details) {
          const it = { of: M.of, there: false };
          it.done = new Promise((r) => {
            it.settle = () => {
              it.there = true;
              r();
            };
          });
          this.planned.set(`${id}:${d}`, it);
        }
    this.opened = Promise.all([import('./worker.js'), import('./bench.js')])
      .then(([{ open }, { here }]) => {
        for (let i = 0; i < n; i++) this.#hire(open(here), i, n);
      })
      .catch((e) => this.#gone(e));
  }
  get open() {
    return this.team.length > 0;
  }
  #hire(w, i, n) {
    this.team.push(w);
    w.left = 0;
    w.onmessage = ({ data: m }) => {
      if (m.key) {
        const it = this.planned.get(m.key);
        if (m.geo && !it?.late) this.shelf.set(m.key, unpack(m.geo));
        if (m.error) this.log.push(`${m.key}: ${m.error}`);
        it?.settle();
      }
      if (m.n) {
        const it = this.orders.get(m.n);
        this.orders.delete(m.n);
        w.left--;
        if (m.error) this.log.push(`${it.id}:${it.detail}: ${m.error}`);
        it.settle(m.geo ? unpack(m.geo) : null);
      }
      if (m.closed) this.#gone(m.closed);
    };
    w.onerror = (e) => {
      e.preventDefault?.();
      this.#gone(e.message || 'the worker did not start');
    };
    w.postMessage({ early: [i, n] });
  }
  /** Nothing depends on the workshop: whoever waits is told to do it himself. */
  #gone(e) {
    this.log.push(`closed: ${e?.message || e}`);
    this.close();
  }
  close() {
    for (const w of this.team) w.terminate();
    this.team = [];
    this.shelf.clear();
    for (const it of this.planned.values()) it.settle();
    for (const it of this.orders.values()) it.settle(null);
    this.orders.clear();
  }

  take(id, detail) {
    const key = `${id}:${detail}`,
      g = this.shelf.get(key) ?? null,
      it = this.planned.get(key);
    this.shelf.delete(key);
    if (it && !g) it.late = true;
    return g;
  }
  #of(system) {
    return [...this.planned.values()].filter((it) => it.of === system);
  }
  has(system) {
    return this.#of(system).every((it) => it.there);
  }
  async ready(system) {
    await Promise.race([Promise.all(this.#of(system).map((it) => it.done)), new Promise((r) => setTimeout(r, PATIENCE))]);
  }
  /** The mountain has been carved: the workers need the same ground. */
  field(h) {
    this.opened.then(() => {
      for (const w of this.team) w.postMessage({ field: h });
    });
  }

  /** Order one geometry. Resolves with it, or with null when the workshop cannot make it. */
  order(o) {
    const w = this.team.reduce((a, b) => (!a || b.left < a.left ? b : a), null);
    if (!w) return Promise.resolve(null);
    const n = ++this.serial,
      it = { ...o };
    it.done = new Promise((r) => {
      it.settle = r;
    });
    this.orders.set(n, it);
    w.left++;
    const regions = {};
    for (const [id, r] of this.ctx.ink.regions)
      regions[id] = { id, x: r.x, y: r.y, w: r.w, h: r.h, pw: r.pw, ph: r.ph, u0: r.u0, v0: r.v0, u1: r.u1, v1: r.v1 };
    w.postMessage({ ...o, n, regions, memory: this.ctx.memory.map });
    return it.done;
  }
  /** The nearest thing that still lacks its finest detail and that nobody works on. */
  #next() {
    const { stage, rigs, camera } = this.ctx;
    let best = null,
      near = Infinity;
    const v = new Vector3();
    const look = (it, d, of = null) => {
      if (d < near && !this.refused.has(it) && !this.taken.has(it)) {
        best = [it, of];
        near = d;
      }
    };
    for (const h of stage.pending()) look(h, h.sphere.center.distanceTo(camera.position));
    for (const r of rigs || [])
      if (r.pending && r.spawned)
        for (const a of r.spawned) look(r, a.root.getWorldPosition(v).distanceTo(camera.position) + (a.root.visible ? 0 : 100)); // the hidden ones last
    for (const s of this.sources) for (const t of s.pending()) look(t, t.centre.distanceTo(camera.position), s);
    return best;
  }
  async finest() {
    await this.opened;
    const { stage, engine } = this.ctx;
    let turn = Promise.resolve();
    const lane = async () => {
      for (let found; this.open && (found = this.#next());) {
        const [it, of] = found;
        try {
          this.taken.add(it);
          const isPiece = !!it.def;
          const g = await this.order(
            isPiece
              ? { kind: 'piece', id: it.id, detail: 2, at: it.at, matrix: it.matrix.toArray(), recipe: it.def.recipe }
              : of
                ? { kind: 'tree', id: it.id, detail: 2, recipe: it.recipe }
                : { kind: 'model', id: it.name, detail: 2, names: Object.keys(it.B), recipe: it.recipe },
          );
          // image.system.js builds it on the page
          if (!g) {
            this.refused.add(it);
            this.taken.delete(it);
            continue;
          }
          do await (turn = turn.then(nextFrame));
          while (engine.lost || engine.hold);
          if (isPiece) {
            if (!it.geos[2]) engine.rehearsal.upload(stage.detail(it, 2, g));
            it.shown = null;
          } else if (of) of.finish(it, g);
          else {
            it.finish(g);
            const m = [...it.spawned][0]?.lods[0];
            if (m) engine.rehearsal.upload(m);
          }
          this.taken.delete(it);
        } catch (e) {
          this.refused.add(it);
          this.taken.delete(it);
          console.error(`[works] "${it.id || it.name}"`, e);
        }
      }
    };
    await Promise.all([...this.team, ...this.team].map(lane)); // two orders per worker, so that none ever waits for the page
  }
}
