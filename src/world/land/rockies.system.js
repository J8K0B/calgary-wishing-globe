// The Rockies (Îyârhe, the shining mountains) along the back of the glass. The shape is thrown, worn and cut in a worker (peaks/carve.js); this file turns the
// numbers into meshes and gives the rest of the world the slopes to stand on.
import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { R_IN } from '../../core/layout.js';
import { LAYER } from '../../core/layers.js';
import { nextFrame } from '../../core/context.js';
import { landHeight } from './heightfield.js';
import { NA, NR, place, sampler } from './peaks/grid.js';

/** The carved mountains, from a worker, or in slices on this thread where workers are not allowed. */
function carved() {
  const here = async () => {
    const it = (await import('./peaks/carve.js')).carve();
    let r,
      t = performance.now();
    do {
      r = it.next();
      if (performance.now() - t > 14) {
        await nextFrame();
        t = performance.now();
      }
    } while (!r.done);
    return r.value;
  };
  return new Promise((resolve, reject) => {
    let w;
    try {
      w = new Worker(new URL('./peaks/carve.worker.js', import.meta.url), { type: 'module' });
    } catch {
      resolve(here());
      return;
    }
    w.onmessage = (e) => {
      w.terminate();
      resolve(e.data);
    };
    w.onerror = (e) => {
      e.preventDefault?.();
      w.terminate();
      here().then(resolve, reject);
    };
  });
}
const carving = carved(); // begins as soon as the file has loaded, while other parts are still being fetched
carving.catch(() => {});

const surface = /* glsl */ `
float steep = 1. - n.y; float big = fbm2(vec3(p*1.7)), fine = vnoise(p*9.);
float bed = sin((p.y + .22*p.x + .35*big)*26.)*.5 + .5; // the beds of old sea floors, tilted
vec3 stone = mix(vec3(.20,.205,.22), vec3(.40,.385,.37), bed*.55 + .45*fine);
s.albedo = stone; s.rough = .95; s.height = .012*fine + .01*bed; s.snowable = 1.;
s.snow = smoothstep(.52, .34, steep + .22*(fine - .5) - .30*(uSnowCover - .75)) * smoothstep(-3.0, -2.2, p.y + .3*big);
`;

export default {
  id: 'rockies',
  order: 15,
  async init(ctx) {
    const { terrain, scene } = ctx,
      { h } = await carving;
    terrain.setPeaks(sampler(h));
    ctx.works?.field(h);
    const mat = ctx.mat.make({ name: 'rockies', surface }),
      meshes = [];
    for (const [step, name, layer] of [
      [2, 'rockies', LAYER.SOLID],
      [6, 'rockies-reflection', LAYER.REFLECT],
    ]) {
      const cols = NA / step,
        rows = NR / step,
        pos = new Float32Array((cols + 1) * (rows + 1) * 3),
        index = [];
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++) {
          let [x, z] = place(i * step, j * step);
          let y = terrain.heightAt(x, z);
          const lim = Math.sqrt(R_IN * R_IN - y * y),
            r = Math.hypot(x, z);
          if (r > lim) {
            x *= lim / r;
            z *= lim / r;
            y = terrain.heightAt(x, z);
          }
          const over = h[j * step * (NA + 1) + i * step] - landHeight(x, z);
          pos.set([x, over > 0.05 ? y : y - 0.12, z], (j * (cols + 1) + i) * 3);
          if (i < cols && j < rows && over > -0.2) {
            const a = j * (cols + 1) + i,
              c = a + cols + 1;
            index.push(a, a + 1, c, a + 1, c + 1, c);
          }
        }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(pos, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      const m = new Mesh(g, mat);
      m.name = name;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      if (layer === LAYER.SOLID) m.layers.enable(layer);
      else m.layers.set(layer);
      scene.add(m);
      meshes.push(m);
      await nextFrame();
    }
    const at = ([a, r]) => {
      const x = Math.sin(a) * r,
        z = -Math.cos(a) * r;
      return [x, terrain.heightAt(x, z), z];
    };
    ctx.touch.add({
      id: 'rockies',
      name: 'The Rockies',
      meaning: 'An hour west of the city, and in every photograph of it.',
      at: at([-0.63, 8.0]),
      r: 0.8,
      order: 60,
      focus: { dist: 7, az: 0.5, el: 0.25 },
    });
    return {
      dispose() {
        for (const m of meshes) {
          m.geometry.dispose();
          m.removeFromParent();
        }
        mat.dispose();
      },
    };
  },
};
