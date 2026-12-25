// The bench of the workshop: what a worker does all day. It builds the same geometry the page would, from the same modules, with a twin of `ctx`
// that holds what a builder may need: the ground (terrain, with the page's own copy of the mountains), the ink regions as the page has laid
// them out, what this browser remembers, the palette. Anything else a builder reaches for is refused, loudly, and the page builds that thing itself.
//
//   page -> bench   { field }                                          the heights of the mountains
//                   { n, kind: 'piece', id, detail, at, matrix, recipe, regions, memory }   { n, kind: 'model', id, detail, names, recipe, regions, memory }
//                   { n, kind: 'tree', id, detail, recipe }            a plant of the grove (world/nature/lib/grove.js)
//                   { early: [part, parts] }                           make every model that can be made unasked, this worker's share of them
//   bench -> page   { key, geo }   { key, error }      { n, geo }   { n, error }
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Kit } from '../kit.js';
import { P, col, css } from '../palette.js';
import * as layout from '../layout.js';
import { Terrain } from '../heightfield.js';
import { sampler } from '../../world/land/peaks/grid.js';
import { pieceLoaders } from '../../world/index.js';
import { MODELS } from './models.js';

export const here = import.meta.url; // the page asks for this and tells the worker

/** An object that knows its limits: reading what it does not have is an error, not `undefined`. */
const own = (k) => typeof k === 'symbol' || k[0] === '_'; // _names are a builder's private notes
const strict = (name, have) =>
  new Proxy(have, {
    get(t, k) {
      if (own(k) || k in t) return t[k];
      throw new Error(`the workshop has no ${name}.${String(k)}`);
    },
    set(t, k, v) {
      if (!own(k)) throw new Error(`the workshop cannot change ${name}`);
      t[k] = v;
      return true;
    },
  });
const terrain = new Terrain();
let regions = {},
  memory = new Map();
const region = (id) => {
  const r = regions[id];
  if (!r) throw new Error(`the workshop has no ink region "${id}"`);
  return r;
};
const twin = strict('ctx', {
  terrain,
  ink: strict('ctx.ink', { region }),
  memory: strict('ctx.memory', { get: (key, fallback = null) => (memory.has(key) ? memory.get(key) : fallback) }),
  P,
  col,
  css,
  layout,
});

/** A geometry as a parcel of typed arrays, and the list of buffers to hand over with it. */
function pack(g) {
  const attributes = Object.entries(g.attributes).map(([name, a]) => [name, a.array, a.itemSize, a.normalized]),
    { min, max } = g.boundingBox,
    { center, radius } = g.boundingSphere;
  const geo = { name: g.name, attributes, index: g.index.array, box: [min.toArray(), max.toArray()], ball: [...center.toArray(), radius] };
  return [geo, [...attributes.map((a) => a[1].buffer), geo.index.buffer]];
}

// Things that a system makes by itself. Their definition says how to make them again: recipe: [name, what the maker was given]. Every folder of the
// world keeps its own list in a file *.recipes.js:   export default (twin) => ({ spruce: async (i) => (await import('./spruces.system.js')).spruce(twin, i) })
const RECIPES = Object.assign(
  {},
  ...Object.values(import.meta.glob('../../world/**/*.recipes.js', { eager: true, import: 'default' })).map((list) => list(twin)),
);
const recall = ([name, given]) => RECIPES[name](given);

async function model(id, detail, names, recipe) {
  const M = MODELS[id];
  if (!M && !recipe) throw new Error(`the workshop has no model "${id}"`);
  const k = new Kit({ detail, name: id, skinned: true }),
    B = names && Object.fromEntries(names.map((n, i) => [n, i]));
  if (recipe) (await recall(recipe))(k, B);
  else M.make(await (M.loaded ??= M.load()), k, B, twin);
  return k.build();
}

async function tree({ id, detail, recipe }) {
  const k = new Kit({ detail, name: id });
  (await recall(recipe))(k);
  return k.build();
}

let pieces; // every *.piece.js, by id
const piece = async ({ id, detail, at, matrix, recipe }) => {
  pieces ??= Promise.all(Object.values(pieceLoaders).map((load) => load().catch(() => ({})))).then(
    (ms) =>
      new Map(
        ms
          .flatMap((m) => [m.default].flat())
          .filter(Boolean)
          .map((d) => [d.id, d]),
      ),
  );
  const def = recipe ? await recall(recipe) : (await pieces).get(id);
  if (!def?.static) throw new Error(`the workshop has no piece "${id}"`);
  const M = new Matrix4().fromArray(matrix),
    q = new Quaternion().setFromRotationMatrix(M),
    api = {};
  const h = strict('h', {
    id,
    def,
    at,
    matrix: M,
    world: (p, out = new Vector3()) => out.set(...p).applyMatrix4(M),
    dir: (p, out = new Vector3()) => out.set(...p).applyQuaternion(q),
    api,
  });
  const k = new Kit({ detail, name: id });
  k.stack = [M.clone()];
  def.static(k, twin, h);
  return k.build();
};

export async function work(port, early) {
  let turn = Promise.resolve();
  const send = (head, g) => {
    const [geo, buffers] = pack(g);
    port.postMessage({ ...head, geo }, buffers);
  };
  const hear = ({ data: m }) => {
    if (m.field) terrain.setPeaks(sampler(m.field));
    if (m.early) {
      const [part, parts] = m.early,
        groups = [
          ...new Set(
            Object.entries(MODELS)
              .filter(([, M]) => M.early)
              .map(([id, M]) => M.group || id),
          ),
        ],
        mine = Object.entries(MODELS).filter(([id, M]) => M.early && groups.indexOf(M.group || id) % parts === part);
      for (const [id, M] of mine)
        for (const d of M.details)
          turn = turn.then(async () => {
            const key = `${id}:${d}`;
            try {
              send({ key }, await model(id, d));
            } catch (e) {
              port.postMessage({ key, error: String(e) });
            }
          });
    }
    if (m.kind)
      turn = turn.then(async () => {
        if (m.regions) {
          regions = m.regions;
          memory = m.memory;
        }
        try {
          send(
            { n: m.n },
            m.kind === 'piece' ? await piece(m) : m.kind === 'tree' ? await tree(m) : await model(m.id, m.detail, m.names, m.recipe),
          );
        } catch (e) {
          port.postMessage({ n: m.n, error: String(e?.message || e) });
        }
      });
  };
  port.onmessage = hear;
  early.forEach(hear);
}
