import { Mesh, Sphere, Vector3 } from 'three';
import { Kit, mixColor } from '../../core/kit.js';
import { TAU } from '../../core/random.js';
import { Glass } from '../../world/stampede/lib/glass.js';
import { STAND } from './place.js';

// The little globe as one sees it in passing: a souvenir among souvenirs, with a walnut foot, a leather band and a buckle, and behind its glass a painted
// Dome of a few dozen triangles. From nearer by portal.js puts the real thing in its place, and foot.js the real base.
const { sin, cos, PI, abs } = Math;
/** Outline of the foot in tenths of the glass, as shape.js in world/globe/base has it, simplified: [radius, height], with the substance of each run. */
const FOOT = [
  ['wood', 'walnut', [[11, -8.06], [10.94, -7.8], [11.14, -7.42], [10.74, -7.2], [10.64, -7.02], [10.45, -6.93]]], // prettier-ignore
  ['leather', 'leather', [[10.45, -6.93], [10.52, -6.86], [10.45, -5.9], [10.3, -4.74], [10.2, -4.66]]], // prettier-ignore
  ['wood', 'walnut', [[10.2, -4.66], [10.38, -4.5], [10.2, -4.24], [9.86, -4.18]]], // prettier-ignore
  ['metal', 'brass', [[9.86, -4.18], [9.93, -4.05], [9.7, -3.95], [9.5, -3.88], [9.35, -3.72]]], // prettier-ignore
];

function foot(k) {
  const fine = k.d === 2,
    seg = 40;
  // a round of wood with red felt on it, as one shows a trophy
  k.cyl(STAND.r, STAND.r - 0.002, STAND.h - 0.002, {
    at: [0, -0.8095 - (STAND.h + 0.002) / 2 / k.R, 0].map((v) => v * k.R),
    seg,
    kind: 'wood',
    color: 'walnut',
    snow: 0,
    grain: 'x',
  });
  k.cyl(STAND.r - 0.004, STAND.r - 0.004, 0.002, { at: [0, -0.8095 * k.R - 0.001, 0], seg, kind: 'wool', color: 'oxblood', snow: 0 });
  k.step = k.idx.n; // this much stays when the real base comes
  for (const [kind, color, line] of FOOT)
    k.lathe(
      line.map(([r, y]) => [(r * k.R) / 10, (y * k.R) / 10]),
      { seg, kind, color, snow: 0, crease: 0.5, glow: kind === 'leather' ? 0.07 : 0.015, rough: kind === 'metal' ? 0.3 : 0.42 },
    );
  // the buckle, and a row of studs
  const at = (a, y, r) => [sin(a) * r * k.R, y * k.R, cos(a) * r * k.R],
    brass = { kind: 'metal', color: 'goldLeaf', snow: 0, rough: 0.26, glow: 0.02 };
  // bent round the belt as buckle.js bends the real one, and everywhere a little lower, so that this one never shows through while they change places
  const oval = (w, h, y, low, o) =>
    k.sheet(
      (u, v) => {
        const q = 0.03 + 0.97 * v,
          round = (f) => Math.sign(f) * abs(f) ** 0.74 * q,
          X = round(cos(u * TAU)) * w,
          Y = y - round(sin(u * TAU)) * h;
        return at(X / 1.06, Y - 0.586, 1.0685 - 0.185 * Y - low + 0.01 * (1 - q ** 4));
      },
      28,
      3,
      { ...brass, exact: true, ...o },
    );
  oval(0.286, 0.143, 0, 0.004, { color: mixColor(mixColor('silver', 'goldLeaf', 0.4), 'walnut', 0.45) });
  oval(0.225, 0.045, -0.004, 0, {});
  if (!fine) return;
  for (let i = 0; i < 36; i++) {
    const a = (i + 0.5) * (TAU / 36);
    if (abs(cos(a) - 1) < 0.045) continue;
    for (const y of [-0.5, -0.66]) k.ball(0.012 * k.R, { at: at(a, y, y === -0.5 ? 1.034 : 1.05), sub: 0, ...brass });
  }
}

/** What is behind the glass, in radii. */
function inside(k) {
  const o = { kind: 'paint', snow: 0, glow: 0.05 },
    floor = -0.33,
    fine = k.d === 2;
  // snow, a little higher where the mountains are
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        r = (1 - v) * 0.92,
        z = cos(a) * r;
      return [sin(a) * r, floor + 0.05 * Math.max(0, -z), z];
    },
    fine ? 28 : 14,
    3,
    { ...o, exact: true, color: 'snow' },
  );
  for (const [x, z, h, r] of [[-0.55, -0.6, 0.46, 0.3], [-0.24, -0.76, 0.34, 0.26], [0.34, -0.74, 0.38, 0.24], [0.56, -0.6, 0.44, 0.24], [0.1, -0.82, 0.26, 0.22]]) // prettier-ignore
    k.cyl(r, 0, h, { ...o, at: [x, floor + h / 2, z], seg: 6, flat: true, open: true, color: 'limestone', tint: (_, y) => (y > h * 0.02 ? 'snow' : null) }); // prettier-ignore
  // the Tower
  k.cyl(0.022, 0.016, 0.42, { ...o, at: [-0.01, floor + 0.2, -0.6], seg: 6, color: 'concrete' });
  k.cyl(0.05, 0.062, 0.07, { ...o, at: [-0.01, floor + 0.44, -0.6], seg: 8, color: 'signal' });
  // the Dome: a drum under a saddle, and the red band where they meet
  const R = 0.415,
    z0 = -0.06,
    n = fine ? 36 : 18,
    rim = (a, r = R) => floor + 0.235 + (r / R) ** 2 * (0.11 * sin(a) ** 2 - 0.06 * cos(a) ** 2);
  const wall = (y0, y1, out, color, extra) =>
    k.sheet(
      (u, v) => {
        const a = u * TAU;
        return [sin(a) * (R + out), (v ? y1 : y0)(a), z0 + cos(a) * (R + out)];
      },
      n,
      1,
      { ...o, exact: true, color, ...extra },
    );
  wall(() => floor, () => floor + 0.055, -0.03, 'lantern', { kind: 'window', color: 'window' }); // prettier-ignore
  wall(() => floor + 0.055, (a) => rim(a) - 0.034, -0.012, 'concrete'); // prettier-ignore
  wall((a) => rim(a) - 0.036, (a) => rim(a) + 0.006, 0, 'signal', { kind: 'lacquer' }); // prettier-ignore
  k.sheet(
    (u, v) => {
      const a = -u * TAU,
        r = v * R;
      return [sin(a) * r, rim(a, r) + 0.006, z0 + cos(a) * r];
    },
    n,
    fine ? 5 : 3,
    { ...o, exact: true, color: mixColor('roof', 'snow', 0.6) },
  );
}

export class Stand {
  constructor(ctx, { at, r, h }) {
    this.ctx = ctx;
    this.at = new Vector3(...at);
    this.r = r;
    this.detail = -1;
    this.open = false; // the real base has taken the place of this foot
    this.whole = true; // nor has the real picture taken that of the scene behind the glass
    const make = (name, fn, scale) => {
      const geo = [1, 2].map((d) => {
          const k = new Kit({ detail: d, name: `globelet:${name}` });
          k.R = r;
          k.at(at, [0, h, 0], () => fn(k), scale);
          const g = k.build();
          g.boundingSphere = new Sphere(this.at.clone(), r * 1.6);
          g.userData.step = k.step;
          return g;
        }),
        m = new Mesh(geo[0], ctx.mat.kit);
      m.name = `globelet:${name}`;
      m.matrixAutoUpdate = m.visible = false;
      m.receiveShadow = true;
      m.userData.geo = geo;
      ctx.scene.add(m);
      return m;
    };
    this.foot = make('foot', foot, 1);
    this.scene = make('inside', inside, r);
    this.glass = new Glass(ctx, { name: 'globelet:glass', balls: [{ at, r }], flakes: 40 });
  }
  /** shown: the detail in which the booth is seen, 0 from the desk. */
  update(dt, shown) {
    const d = shown > 0 ? shown : 0,
      { foot, scene, glass } = this;
    if (d && d !== this.detail) for (const m of [foot, scene]) m.geometry = m.userData.geo[d - 1];
    this.detail = d;
    foot.visible = d > 0;
    foot.geometry.setDrawRange(0, this.open ? foot.geometry.userData.step : Infinity);
    scene.visible = d > 0 && this.whole;
    glass.show(d > 0 && this.whole);
    if (d) glass.update(dt);
  }
  stir(k) {
    this.glass.stir(k);
  }
  dispose() {
    for (const m of [this.foot, this.scene]) {
      for (const g of m.userData.geo) g.dispose();
      m.removeFromParent();
    }
    this.glass.dispose();
  }
}
