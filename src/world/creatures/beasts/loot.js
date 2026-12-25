import { Mesh } from 'three';
import { Kit } from '../../../core/kit.js';

// What a magpie thinks is worth having: small, light and shiny. Each thing has its origin where the beak holds it; the beak points to +z.
const GOLD = 0xe8b23c,
  BRASS = 0xcf9a3e,
  SILVER = 0xdfe5ee,
  { PI, sin, cos } = Math,
  metal = (color, o = {}) => ({ kind: 'metal', color, rough: 0.2, snow: 0, grain: 0, ...o }),
  hoop = (r, x, y, z, flat = true, n = 14) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * PI;
      return flat ? [x + r * cos(a), y, z + r * sin(a)] : [x + r * cos(a), y + r * sin(a), z];
    });
const THINGS = {
  coin(k) {
    k.lathe([[0, 0.0007], [0.0066, 0.0007], [0.0071, 0.0011], [0.0082, 0.0011], [0.0086, 0.0006], [0.0086, -0.0006], [0.0082, -0.0011], [0.0071, -0.0011], [0.0066, -0.0007], [0, -0.0007]], { at: [0, 0, 0.007], seg: 22, ...metal(GOLD) }); // prettier-ignore
  },
  ring(k) {
    k.tube(hoop(0.0066, 0, 0, 0.0056), 0.0011, { closed: true, steps: 30, seg: 8, ...metal(GOLD) });
    k.lathe([[0, 0], [0.0021, 0.0012], [0.0021, 0.0026], [0, 0.0026]], { at: [0, 0, 0.0124], rot: [PI / 2, 0, 0], seg: 8, ...metal(GOLD) }); // prettier-ignore
    k.ball(0.0027, { at: [0, 0, 0.0152], seg: 8, kind: 'ice', color: 0x3f8fe8, rough: 0.05, snow: 0, glow: 0.12 });
  },
  key(k) {
    k.tube(hoop(0.0056, -0.0125, 0, 0), 0.0013, { closed: true, steps: 26, seg: 7, ...metal(BRASS) });
    k.cyl(0.0013, 0.0013, 0.026, { at: [0.006, 0, 0], rot: [0, 0, PI / 2], seg: 10, ...metal(BRASS) });
    k.cyl(0.0021, 0.0021, 0.0022, { at: [-0.0062, 0, 0], rot: [0, 0, PI / 2], seg: 10, ...metal(BRASS) });
    for (const [x, l] of [[0.0125, 0.0062], [0.0168, 0.0048]]) k.box(0.0024, 0.0014, l, { at: [x, 0, l / 2], bevel: 0.0002, ...metal(BRASS) }); // prettier-ignore
  },
  spoon(k) {
    k.tube([[-0.026, 0.0012, 0], [-0.014, 0.0002, 0], [0, 0, 0], [0.0095, 0.0014, 0]], (u) => 0.0017 - 0.0007 * sin(PI * Math.min(1, u * 1.2)), { steps: 16, seg: 8, ...metal(SILVER) }); // prettier-ignore
    k.ball(0.0062, { at: [0.0158, 0.0008, 0], scale: [1.42, 0.3, 1], seg: 18, ...metal(SILVER) });
  },
  bell(k) {
    k.tube(hoop(0.0026, 0, -0.0016, 0, false, 10), 0.0006, { closed: true, steps: 16, seg: 6, ...metal(SILVER) });
    k.ball(0.0074, { at: [0, -0.0112, 0], seg: 20, ...metal(SILVER) });
    k.cyl(0.0079, 0.0079, 0.0011, { at: [0, -0.0112, 0], seg: 24, ...metal(SILVER) });
    k.box(0.0008, 0.0062, 0.0152, { at: [0, -0.0166, 0], kind: 'skin', color: 0x11131a, rough: 0.9, snow: 0 });
  },
};
export const LOOT = Object.keys(THINGS);
export function loot(ctx, name) {
  const k = new Kit({ detail: 2, name: `loot-${name}` });
  THINGS[name](k);
  const m = new Mesh(k.build(), ctx.mat.kit);
  m.name = `magpie:${name}`;
  m.customDepthMaterial = ctx.mat.kit.depthMaterial;
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** A glint: four thin rays, turned to whoever looks. */
export function glint(ctx) {
  const k = new Kit({ detail: 2, name: 'glint' }),
    p = [],
    n = [],
    g = [],
    i = [];
  for (let q = 0; q < 8; q++) {
    const a = (q / 8) * 2 * PI,
      r = q % 2 ? 0.0011 : q % 4 ? 0.0095 : 0.0135;
    p.push(sin(a) * r, cos(a) * r, 0);
    n.push(0, 0, 1);
    g.push(0, 0);
  }
  p.push(0, 0, 0);
  n.push(0, 0, 1);
  g.push(0, 0);
  for (let q = 0; q < 8; q++) i.push(8, (q + 1) % 8, q);
  k.emit({ p, n, g, i }, { kind: 'flame', color: 0xfff6dc, snow: 0 });
  const m = new Mesh(k.build(), ctx.mat.kit);
  m.name = 'magpie:glint';
  m.visible = false;
  return m;
}
