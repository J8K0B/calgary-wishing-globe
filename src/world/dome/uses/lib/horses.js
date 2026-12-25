// Horses that gallop on the floor of the Dome: members of a folk (cast.js) with four legs, in the scale of the street, 0.38 at the withers, nose toward +z.
//
//   h.folk([horse({ coat: 'bay', cloth: 'turquoise' }), { seed: 1, as: 'western' }, ...])
//   cast.put(0, { x, z, h, lean, move: gallop, t: strides, o: { k: 1 } })          k: 0 stands, 1 gallops
//   cast.where(0, 'chest', SADDLE, out)                                            where somebody can sit, stand or kneel: a point of the building
import { Clay } from '../../../../core/clay.js';

const { sin, cos, max, min, PI } = Math,
  TAU = PI * 2;

const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.32, -0.1]],
  chest: ['hips', [0, 0.32, 0.02]],
  neck: ['chest', [0, 0.355, 0.12]],
  head: ['neck', [0, 0.485, 0.222]],
  tail: ['hips', [0, 0.36, -0.182]],
  tail2: ['tail', [0, 0.275, -0.222]],
};
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  // prettier-ignore
  BONES[`fore${c}`] = ['chest', [s * 0.043, 0.285, 0.112]];
  BONES[`knee${c}`] = [`fore${c}`, [s * 0.042, 0.145, 0.114]];
  BONES[`pas${c}`] = [`knee${c}`, [s * 0.042, 0.05, 0.108]];
  BONES[`hind${c}`] = ['hips', [s * 0.046, 0.3, -0.12]];
  BONES[`hock${c}`] = [`hind${c}`, [s * 0.046, 0.155, -0.168]];
  BONES[`heel${c}`] = [`hock${c}`, [s * 0.045, 0.052, -0.156]];
}
/** On its back, and where a hand would be on the reins. */
export const SADDLE = [0, 0.39, -0.012],
  WITHERS = [0, 0.4, 0.07];

const COATS = {
  bay: { coat: 'leather', legs: 'ink', hair: 'ink', nose: 'leatherDark', blaze: 'felt' },
  grey: { coat: 'felt', legs: 'canvas', hair: 'silver', nose: 'slate' },
  gold: { coat: 'goldLeaf', legs: 'canvas', hair: 'felt', nose: 'leather', blaze: 'felt' },
  black: { coat: 'black', legs: 'black', hair: 'ink', nose: 'ink', blaze: 'felt', socks: 'felt' },
  pinto: { coat: 'bark', legs: 'felt', hair: 'leatherDark', nose: 'leatherDark', blaze: 'felt', patches: 'felt' },
};

export function horse({ coat = 'bay', cloth = 'signal', trim = 'amber', size = 1, plume = null } = {}) {
  const c = { ...COATS[coat] };
  return { bones: BONES, size, tone: null, thing: (k, on) => draw(k, on, c, cloth, trim, plume) };
}
function draw(k, on, c, cloth, trim, plume) {
  const B = (n) => on(n).bone,
    m = new Clay({ blend: 0.03, color: c.coat });
  // the barrel, from behind to the front
  m.ball([0, 0.318, -0.112], 0.071, { scale: [0.98, 1.06, 1.12], bone: B('hips') });
  m.ball([0, 0.303, 0.0], 0.07, { scale: [1, 1.0, 1.5], bone: B('hips') });
  m.ball([0, 0.305, 0.1], 0.069, { scale: [0.92, 1.14, 1.12], bone: B('chest') });
  m.limb([[0, 0.352, -0.09, 0.03], [0, 0.354, 0.0, 0.026], [0, 0.372, 0.085, 0.024]], { bone: B('chest') }); // prettier-ignore
  m.limb([[0, 0.335, 0.125, 0.056], [0, 0.405, 0.175, 0.042], [0, 0.468, 0.212, 0.0315]], { bone: B('neck'), blend: 0.035 }); // prettier-ignore
  m.limb([[0, 0.488, 0.222, 0.029], [0, 0.458, 0.268, 0.0245], [0, 0.425, 0.311, 0.0185]], { bone: B('head'), blend: 0.02 }); // prettier-ignore
  m.ball([0, 0.4155, 0.327], 0.0185, { scale: [1.05, 0.95, 1.1], bone: B('head'), blend: 0.014, color: c.nose });
  m.ball([0, 0.452, 0.248], 0.025, { scale: [0.85, 1, 1.1], bone: B('head') });
  if (c.blaze)
    m.ball([0, 0.468, 0.291], 0.012, {
      scale: [0.62, 2.1, 0.8],
      rot: [-0.86, 0, 0],
      bone: B('head'),
      blend: 0.004,
      color: c.blaze,
      hard: true,
    });
  if (c.patches) for (const [x, y, z, r] of [[0.055, 0.33, -0.09, 0.052], [-0.05, 0.31, 0.03, 0.05], [0.045, 0.31, 0.105, 0.04], [-0.03, 0.4, 0.17, 0.034], [-0.05, 0.33, -0.13, 0.036]]) m.ball([x, y, z], r, { scale: [0.72, 1, 1], bone: B(z > 0.06 ? 'chest' : 'hips'), blend: 0.002, color: c.patches, hard: true }); // prettier-ignore
  for (const [s, e] of [
    [1, 'L'],
    [-1, 'R'],
  ]) {
    // prettier-ignore
    m.limb([[s * 0.038, 0.295, 0.11, 0.037], [s * 0.043, 0.222, 0.107, 0.0235], [s * 0.042, 0.15, 0.114, 0.0155]], { bone: B(`fore${e}`), blend: 0.026 }); // prettier-ignore
    m.limb([[s * 0.042, 0.145, 0.114, 0.0155], [s * 0.042, 0.095, 0.111, 0.0108], [s * 0.042, 0.054, 0.108, 0.0122]], { bone: B(`knee${e}`), blend: 0.008, color: c.legs }); // prettier-ignore
    m.limb([[s * 0.042, 0.05, 0.108, 0.0118], [s * 0.042, 0.026, 0.117, 0.0112]], { bone: B(`pas${e}`), blend: 0.006, color: c.socks ?? c.legs }); // prettier-ignore
    m.limb([[s * 0.04, 0.31, -0.122, 0.049], [s * 0.048, 0.24, -0.108, 0.036], [s * 0.046, 0.165, -0.162, 0.0165]], { bone: B(`hind${e}`), blend: 0.026 }); // prettier-ignore
    m.limb([[s * 0.046, 0.158, -0.167, 0.0168], [s * 0.046, 0.1, -0.161, 0.0118], [s * 0.045, 0.056, -0.156, 0.0132]], { bone: B(`hock${e}`), blend: 0.008, color: c.legs }); // prettier-ignore
    m.limb([[s * 0.045, 0.052, -0.156, 0.0125], [s * 0.045, 0.026, -0.147, 0.0118]], { bone: B(`heel${e}`), blend: 0.006, color: c.socks ?? c.legs }); // prettier-ignore
    m.limb([[s * 0.0155, 0.508, 0.222, 0.0085], [s * 0.0205, 0.538, 0.222, 0.0025]], { bone: B('head'), blend: 0.006 }); // prettier-ignore
  }
  k.clay(m, { kind: 'fur', cells: [0.032, 0.0135, 0.0125], rough: 0.62, snow: 0 });
  // hooves and eyes
  for (const [s, e] of [
    [1, 'L'],
    [-1, 'R'],
  ]) {
    // prettier-ignore
    for (const [n, x, z] of [[`pas${e}`, 0.042, 0.121], [`heel${e}`, 0.045, -0.143]]) k.cyl(0.0165, 0.0125, 0.023, { at: [s * x, 0.0115, z], seg: 13, kind: 'leather', color: 'leatherDark', ...on(n) }); // prettier-ignore
    k.ball(0.0052, { at: [s * 0.0222, 0.475, 0.258], sub: 2, kind: 'skin', color: 'black', rough: 0.12, ...on('head') });
  }
  // mane and tail
  const hair = { kind: 'fur', color: c.hair },
    n = k.d ? 9 : 4;
  for (let i = 0; i <= n; i++) {
    const q = i / n,
      y = 0.4 + 0.102 * q,
      z = 0.098 + 0.112 * q;
    k.tube([[0, y + 0.004, z + 0.008], [0.016, y + 0.012, z - 0.002], [0.034, y - 0.03, z - 0.006], [0.036, y - 0.066 + 0.02 * q, z - 0.012]], (t) => 0.0098 * (1 - 0.62 * t) * (k.d ? 1 : 1.9), { steps: 5, seg: 7, ...hair, ...on(q > 0.86 ? 'head' : 'neck') }); // prettier-ignore
  }
  if (k.d) k.tube([[0, 0.518, 0.216], [0.004, 0.514, 0.244], [0.006, 0.484, 0.268]], (t) => 0.0088 * (1 - 0.6 * t), { steps: 4, seg: 7, ...hair, ...on('head') }); // prettier-ignore
  k.tube([[0, 0.362, -0.18], [0, 0.35, -0.212], [0, 0.275, -0.224], [0, 0.18, -0.222], [0, 0.105, -0.212]], (t) => 0.0115 + 0.0155 * sin(PI * min(1, t * 1.12)) ** 1.1 * (1 - 0.35 * t), { steps: 12, seg: 12, ...hair, skin: (x, y) => { const w = max(0, min(1, (0.33 - y) / 0.09)); return [[B('tail'), 1 - w], [B('tail2'), w]]; } }); // prettier-ignore
  if (!cloth) return;
  // the cloth, the saddle, the strap round the belly
  const over = (r, z0, z1, wide, o) =>
    k.sheet((u, v) => { const q = (u - 0.5) * 2 * wide, z = z0 + (z1 - z0) * v, back = 0.302 + 0.006 * cos(z * 20); return [sin(q) * (0.0735 + r), back + cos(q) * (0.073 + r) + 0.004 * max(0, z) * 10, z]; }, 12, 5, { two: true, ...o, ...on('chest') }); // prettier-ignore
  over(0.005, -0.075, 0.058, 1.28, { kind: 'cloth', color: cloth });
  over(0.0065, -0.075, -0.064, 1.29, { kind: 'cloth', color: trim });
  over(0.0065, 0.047, 0.058, 1.29, { kind: 'cloth', color: trim });
  over(0.012, -0.046, 0.036, 0.62, { kind: 'leather', color: 'leather' });
  k.tube(Array.from({ length: 12 }, (_, i) => [sin((i / 12) * TAU) * 0.0755, 0.302 + cos((i / 12) * TAU) * 0.0775, 0.038]), 0.0035, { closed: true, steps: 22, seg: 5, kind: 'leather', color: 'leatherDark', ...on('chest') }); // prettier-ignore
  if (k.d) {
    k.tube([[-0.034, 0.375, -0.05], [-0.022, 0.4, -0.058], [0.022, 0.4, -0.058], [0.034, 0.375, -0.05]], 0.0068, { steps: 8, seg: 7, kind: 'leather', color: 'leatherDark', ...on('chest') }); // prettier-ignore
    k.cyl(0.0042, 0.0042, 0.026, {
      at: [0, 0.401, 0.041],
      rot: [0.35, 0, 0],
      seg: 8,
      kind: 'leather',
      color: 'leatherDark',
      ...on('chest'),
    });
    k.ball(0.0078, { at: [0, 0.415, 0.046], sub: 2, kind: 'leather', color: 'leatherDark', ...on('chest') });
  }
  // bridle
  const strap = { kind: 'leather', color: trim, seg: 5, ...on('head') };
  const ring = (s, r) => { const y = 0.488 - 0.063 * s, z = 0.222 + 0.089 * s; return Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU; return [sin(a) * r, y + cos(a) * r * 0.82, z + cos(a) * r * 0.57]; }); }; // prettier-ignore
  k.tube(ring(0.86, 0.0215), 0.0026, { closed: true, steps: 14, ...strap });
  k.tube(ring(0.26, 0.0305), 0.0026, { closed: true, steps: 14, ...strap });
  if (plume) for (let i = 0; i < 3; i++) k.tube([[0, 0.52, 0.226], [(i - 1) * 0.008, 0.56, 0.222], [(i - 1) * 0.02, 0.588, 0.2]], (t) => 0.004 + 0.009 * sin(PI * min(1, t * 1.1)), { steps: 6, seg: 7, kind: 'fur', color: plume, ...on('head') }); // prettier-ignore
}

/** t: strides. o.k: 0 stands, 1 gallops. o.rear: 0..1, up on the hind legs. */
export function gallop(b, t = 0, o = {}) {
  const { k = 1, rear = 0, seed = 0 } = o,
    a = t * TAU,
    still = 1 - k;
  const step = (U, L, F, phase, A, bent, fold, base) => {
    const q = a + phase * TAU,
      lift = max(0, -sin(q));
    U.rx = -(A * cos(q) + base) * k;
    L.rx = bent * lift ** 0.75 * k;
    F.rx = (fold * lift - 0.35 * max(0, sin(q)) ** 3) * k;
  };
  step(b.hindR, b.hockR, b.heelR, 0, 0.56, 1.0, 0.9, 0.08);
  step(b.hindL, b.hockL, b.heelL, 0.11, 0.56, 1.0, 0.9, 0.08);
  step(b.foreR, b.kneeR, b.pasR, 0.4, 0.66, 1.65, 1.1, 0.06);
  step(b.foreL, b.kneeL, b.pasL, 0.52, 0.66, 1.65, 1.1, 0.06);
  b.hips.y = (0.017 * sin(a + 0.8) + 0.004) * k;
  b.hips.rx = 0.075 * sin(a + 1.9) * k;
  b.chest.rx = -0.05 * sin(a + 1.4) * k;
  b.neck.rx = 0.12 * k + 0.13 * sin(a + 3.4) * k + 0.05 * still * sin(t * 0.7 + seed * 9);
  b.neck.ry = 0.12 * still * sin(t * 0.43 + seed * 5);
  b.head.rx = -0.13 * k - 0.07 * sin(a + 3.6) * k;
  b.tail.rx = 0.12 + (0.86 + 0.12 * sin(a + 0.4)) * k;
  b.tail2.rx = (0.24 + 0.2 * sin(a - 0.9)) * k;
  b.tail.rz = 0.1 * sin(a * 0.5 + seed * 7) + 0.25 * still * sin(t * 1.1 + seed * 9) ** 3;
  if (still > 0.01) {
    b.foreR.rx -= 0.02 * still;
    b.hockL.rx += 0.18 * still * (0.5 + 0.5 * sin(seed * 30));
    b.hindL.rx += -0.1 * still * (0.5 + 0.5 * sin(seed * 30));
  }
  if (rear > 0) {
    b.hips.rx -= 0.82 * rear;
    b.hips.y += 0.03 * rear;
    for (const e of ['L', 'R']) {
      b[`hind${e}`].rx += 0.62 * rear;
      b[`hock${e}`].rx += 0.2 * rear;
      b[`fore${e}`].rx = b[`fore${e}`].rx * (1 - rear) - (1.1 + 0.25 * sin(t * 9 + (e === 'L' ? 0 : 2))) * rear;
      b[`knee${e}`].rx = b[`knee${e}`].rx * (1 - rear) + 1.7 * rear;
    }
    b.neck.rx += 0.3 * rear;
    b.head.rx += 0.35 * rear;
  }
}
