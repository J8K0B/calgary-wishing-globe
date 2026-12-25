// The Bow and the Elbow in winter: ice along the banks, open water where they meet, and the Dome standing in it on its head.
import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { WATER, CONFLUENCE, GROUND_R } from '../../core/layout.js';
import { LAYER } from '../../core/layers.js';
import { extend } from '../../core/services.js';
import { riverField } from './heightfield.js';

const surface = /* glsl */ `
float cloud = fbm2(vec3(p.xz*1.3, 2.)), crack = 1. - smoothstep(.0, .035, abs(vnoise(vec3(p.xz*2.1, 4.)) - .5));
s.albedo = mix(vec3(.30,.42,.50), vec3(.62,.74,.82), cloud) + .12*crack; s.rough = .22 + .3*cloud; s.snowable = .35;
`;

export default {
  id: 'river',
  order: 21,
  init(ctx) {
    const S = 0.09,
      N = Math.ceil((GROUND_R * 2) / S),
      at = new Map(),
      pos = [],
      index = [];
    const vert = (i, j) => {
      const k = i * 4096 + j;
      if (!at.has(k)) {
        at.set(k, pos.length / 3);
        pos.push(-GROUND_R + i * S, WATER, -GROUND_R + j * S);
      }
      return at.get(k);
    };
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = -GROUND_R + (i + 0.5) * S,
          z = -GROUND_R + (j + 0.5) * S;
        if (z < 2 || Math.hypot(x, z) > GROUND_R + 0.02 || riverField(x, z) > 0.42) continue;
        const [a, b, c, d] = [vert(i, j), vert(i + 1, j), vert(i, j + 1), vert(i + 1, j + 1)];
        index.push(a, c, b, b, c, d);
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const mesh = new Mesh(g, ctx.mat.make({ name: 'river', surface }));
    mesh.name = 'river';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.layers.enable(LAYER.SOLID);
    ctx.scene.add(mesh);
    extend(ctx.river, { sing: (x, z) => riverField(x, z) < 0.1 });
    ctx.touch.add({
      id: 'river',
      name: 'Where the rivers meet',
      meaning: 'The Bow comes down from the Rockies, and the Elbow joins it here.',
      at: [CONFLUENCE.x, WATER, CONFLUENCE.z],
      r: 0.7,
      order: 40,
    });
    return { mesh };
  },
};
