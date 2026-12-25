// Where the sets are made. What keeps still is built in a worker (core/works/worker.js) out of the same files, so that somebody who leafs through the ballot never
// feels it; whatever a worker cannot do is done on the page, in small portions between two pictures.
//
//   const forge = new Forge(ctx)
//   await forge.make(set, 1)            the geometry of a set in this detail
//   forge.jobs([f, g, ...], first)      small jobs, one after another, a few milliseconds of every picture. Resolves when these are done. first: before all others
import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { Kit } from '../../../../core/kit.js';
import { flags } from '../../../../core/flags.js';

const SLICE = 6, //    milliseconds of a picture,
  SHARE = 0.15, //   or this part of it, where every picture takes long anyway
  LINGER = 40e3, // the worker goes home when there has been nothing to do for so long
  PATIENCE = 9000;
const nextFrame = () => new Promise((r) => (document.hidden ? setTimeout(r, 30) : requestAnimationFrame(() => r())));

function unpack({ name, attributes, index, box, ball }) {
  const g = new BufferGeometry();
  g.name = name;
  for (const [id, array, size, normalized] of attributes) g.setAttribute(id, new BufferAttribute(array, size, normalized));
  g.setIndex(new BufferAttribute(index, 1));
  g.boundingBox = new Box3(new Vector3(...box[0]), new Vector3(...box[1]));
  g.boundingSphere = new Sphere(new Vector3(...ball), ball[3]);
  return g;
}

export class Forge {
  constructor(ctx) {
    this.ctx = ctx;
    this.list = [];
    this.running = false;
    this.orders = new Map();
    this.serial = 0;
    this.log = [];
    this.alone = flags.still || typeof Worker === 'undefined'; // a picture for the harness waits for nobody
  }

  // ---- on the page ---------------------------------------------------------------------------------
  jobs(work, first = false) {
    if (this.alone) {
      for (const f of work) f();
      return Promise.resolve();
    }
    return new Promise((r) => {
      const all = [...work, r];
      if (first) this.list.unshift(...all);
      else this.list.push(...all);
      this.run();
    });
  }
  async run() {
    if (this.running) return;
    this.running = true;
    const { engine } = this.ctx;
    while (this.list.length) {
      const t = performance.now(),
        slice = Math.max(SLICE, SHARE * (engine.stats?.ms || 0));
      do {
        try {
          this.list.shift()();
        } catch (e) {
          console.error('[uses]', e);
        }
      } while (this.list.length && performance.now() - t < slice);
      do await nextFrame();
      while (engine.hold || engine.lost);
    }
    this.running = false;
  }
  build(set, detail) {
    const k = new Kit({ detail, name: set.h.id });
    k.stack = [set.h.matrix.clone()];
    set.def.static(k, set.ctx, set.h);
    return k.build();
  }

  // ---- in the worker -------------------------------------------------------------------------------
  open() {
    clearTimeout(this.home);
    return (this.worker ??= Promise.all([import('../../../../core/works/worker.js'), import('../../../../core/works/bench.js')])
      .then(([{ open }, { here }]) => {
        const w = open(here);
        w.onmessage = ({ data: m }) => {
          if (m.n) this.settle(m.n, m.geo ? unpack(m.geo) : null, m.error);
          if (m.closed) this.close(m.closed);
        };
        w.onerror = (e) => {
          e.preventDefault?.();
          this.close(e.message || 'the worker did not start');
          this.alone = true;
        };
        return w;
      })
      .catch((e) => {
        this.alone = true;
        this.log.push(String(e));
        return null;
      }));
  }
  settle(n, g, error) {
    const it = this.orders.get(n);
    if (!it) return;
    this.orders.delete(n);
    if (error) this.log.push(`${it.id}: ${error}`);
    it.done(g);
    if (!this.orders.size) {
      clearTimeout(this.home);
      this.home = setTimeout(() => this.close(), LINGER);
    }
  }
  close(why) {
    if (why) this.log.push(String(why));
    this.worker?.then((w) => w?.terminate());
    this.worker = null;
    for (const it of this.orders.values()) it.done(null);
    this.orders.clear();
  }

  async make(set, detail) {
    const { h, def } = set;
    if (!this.alone && !def.page) {
      const w = await this.open();
      if (w) {
        const n = ++this.serial,
          regions = {};
        for (const [id, r] of set.ink?.regions ?? [])
          regions[id] = { id, x: r.x, y: r.y, w: r.w, h: r.h, pw: r.pw, ph: r.ph, u0: r.u0, v0: r.v0, u1: r.u1, v1: r.v1 };
        const g = await new Promise((done) => {
          this.orders.set(n, { id: `${h.id}:${detail}`, done });
          setTimeout(() => this.settle(n, null, 'took too long'), PATIENCE);
          const { x, y, z, h: turn } = h.at;
          w.postMessage({
            n,
            kind: 'piece',
            id: h.id,
            detail,
            at: { x, y, z, h: turn },
            matrix: h.matrix.toArray(),
            recipe: ['use', set.id],
            regions,
            memory: this.ctx.memory.map,
          });
        });
        if (g) return g;
      }
    }
    let g = null;
    await this.jobs(
      [
        () => {
          if (!set.gone) g = this.build(set, detail);
        },
      ],
      true,
    );
    return g;
  }
}
