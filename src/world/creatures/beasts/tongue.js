import { Bone, DynamicDrawUsage, Skeleton, SkinnedMesh, Sphere, Vector3 } from 'three';
import { Kit } from '../../../core/kit.js';
import { clamp, damp, lerp, smoothstep as ss, TAU } from '../../../core/random.js';
import { Task, done } from '../lib/task.js';
import { TONGUE_LIP, TONGUE_ROOT } from './hound.js';
import { lay } from './parts.js';

// The tongue of the hound, a ribbon as long as it has to be. It lies in the lower jaw, hangs over the lip, and where there are stairs it goes down them like a
// carpet: pull() takes it in like a tape measure, roll(length) lets it out again as a roll that turns over from step to step. All of it is worked out from the length:
// the way (jaw, air, floor), and behind the place where it touches down whatever is still rolled up.
const N = 92, //    rings from the root to the tip
  K = 10, //        points in a ring
  COIL = 48, //     so many of the rings for the roll, while there is one
  TIP = 9,
  HALF = 0.0245, // half its width and its thickness, for a dog of size 1
  THICK = 0.0078;
const v = new Vector3(),
  T = new Vector3(),
  X = new Vector3(),
  Y = new Vector3(),
  O = new Vector3(),
  T0 = new Vector3(),
  X0 = new Vector3(),
  Y0 = new Vector3();

export class Tongue {
  constructor(ctx, mat) {
    this.ctx = ctx;
    const k = new Kit({ detail: 1, name: 'tongue', skinned: true }),
      raw = { p: [], n: [], g: [], i: [] };
    for (let j = 0; j <= N; j++)
      for (let i = 0; i < K; i++) {
        const a = (i / K) * TAU;
        raw.p.push(Math.cos(a) * HALF, Math.sin(a) * THICK, (j / N) * 0.3);
        raw.n.push(Math.cos(a), Math.sin(a), 0);
        raw.g.push((j / N) * 0.3, Math.cos(a) * HALF);
      }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < K; i++) {
        const a = j * K + i,
          b = j * K + ((i + 1) % K);
        raw.i.push(a, b, b + K, a, b + K, a + K);
      }
    lay(k, raw, {
      kind: 'skin',
      bones: 0,
      // paler toward the edges, darkest down the middle
      paint: (x, y, z, i) => {
        const c = Math.abs(Math.cos(((i % K) / K) * TAU)),
          up = Math.sin(((i % K) / K) * TAU) > -0.1,
          e = up ? ss(0, 0.7, c) : 0.2;
        return [lerp(118, 208, e), lerp(2, 20, e), lerp(9, 26, e)];
      },
      rough: 0.56,
      phase: 0.2,
      snow: 0,
      wind: 0,
    });
    const g = (this.geo = k.build()),
      bone = new Bone();
    g.attributes.position.setUsage(DynamicDrawUsage);
    g.attributes.normal.setUsage(DynamicDrawUsage);
    g.boundingSphere = new Sphere(new Vector3(), 3);
    const m = (this.mesh = new SkinnedMesh(g, mat));
    m.name = 'tongue';
    m.add(bone);
    m.bind(new Skeleton([bone]), m.matrixWorld.clone().identity());
    m.boundingSphere = g.boundingSphere;
    m.receiveShadow = true;
    m.visible = false;
    ctx.scene.add(m);
    this.total = 0.07; //  how much of it is out, in the world
    this.laid = 0.07; //   and how much of that has unrolled
    this.v = 0;
    this.task = null;
    this.mode = '';
    this.sway = [0, 0]; // how far it trails behind when he runs
    this.way = new Float32Array(400 * 7); // x y z, the way across, and how far it is to here
    this.n = 0;
    this.on = null;
    this.mid = [0, 0, 0]; // a place on it for a finger
    this.end = [0, 0, 0];
  }
  dispose() {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mesh.skeleton.dispose();
  }

  // ---- what one can ask of it ---------------------------------------------------------------------------
  set(length) {
    this.finish(false);
    this.total = this.laid = length;
  }
  /** In it goes. */
  pull(quick = 1) {
    this.finish(false);
    this.laid = this.total;
    this.mode = 'pull';
    this.v = 0.1;
    this.quick = quick;
    return (this.task = new Task());
  }
  /** Out it comes: this much. on(i): it has rolled over step i. */
  roll(length, on = null) {
    this.finish(false);
    this.total = length;
    this.mode = 'roll';
    this.v = 0.22;
    this.on = on;
    this.step = 0;
    if (length <= this.laid) {
      this.laid = length;
      this.mode = '';
      return done(true);
    }
    return (this.task = new Task());
  }
  /** Back and forth over the place where it has got to. */
  lick(seconds) {
    this.finish(false);
    this.mode = 'lick';
    this.v = 0;
    this.quick = seconds;
    return (this.task = new Task());
  }
  finish(ok) {
    const t = this.task;
    this.task = null;
    this.mode = '';
    t?.finish(ok);
  }

  // ---- every frame --------------------------------------------------------------------------------------
  /** q: the dog. size: how large he is. floor: where it goes when it reaches the ground (see floorLine), or null for a tongue that only hangs. vx, vz: how fast he goes. */
  update(dt, q, size, floor, vx = 0, vz = 0) {
    const root = q.spot('jaw', TONGUE_ROOT, this.a ?? (this.a = [])),
      lip = q.spot('jaw', TONGUE_LIP, this.b ?? (this.b = [])),
      E = q.bones.jaw.matrixWorld.elements,
      S = size,
      inner = Math.hypot(lip[0] - root[0], lip[1] - root[1], lip[2] - root[2]);
    if (this.mode === 'pull') {
      this.v = Math.min(this.v + dt * 7 * this.quick, 3.4 * this.quick);
      this.total = this.laid = this.total - this.v * dt;
      if (this.total < -inner * 0.62) {
        this.total = this.laid = -inner * 0.62;
        this.finish(true);
      }
    } else if (this.mode === 'roll') {
      this.v = Math.min(this.v + dt * 1.5, 1.15);
      this.laid = Math.min(this.total, this.laid + this.v * dt);
      if (this.laid >= this.total) this.finish(true);
    } else if (this.mode === 'lick') {
      const back = (t) => 0.021 * (1 - Math.cos(t * 9.7)) * ss(0, 0.3, t) * ss(this.quick, this.quick - 0.4, t),
        was = back(this.v);
      this.v += dt;
      this.total = this.laid += was - back(this.v);
      if (this.v >= this.quick) this.finish(true);
    }
    // ---- the way: jaw, air, floor
    const W = this.way;
    let n = 0;
    const add = (x, y, z, a, b, c) => {
      const i = n * 7;
      W[i] = x;
      W[i + 1] = y;
      W[i + 2] = z;
      W[i + 3] = a;
      W[i + 4] = b;
      W[i + 5] = c;
      W[i + 6] = n ? W[i - 1] + Math.hypot(x - W[i - 7], y - W[i - 6], z - W[i - 5]) : 0;
      n++;
    };
    X0.set(E[0], E[1], E[2]).normalize();
    T0.set(lip[0] - root[0], lip[1] - root[1], lip[2] - root[2]).divideScalar(inner || 1);
    Y0.crossVectors(T0, X0);
    for (let i = 0; i <= 4; i++) {
      const u = i / 4,
        h = 0.004 * S * Math.sin(PI * u);
      add(lerp(root[0], lip[0], u) + Y0.x * h, lerp(root[1], lip[1], u) + Y0.y * h, lerp(root[2], lip[2], u) + Y0.z * h, X0.x, X0.y, X0.z);
    }
    let start = 0,
      fx = T0.x,
      fz = T0.z,
      l = Math.hypot(fx, fz) || 1;
    fx /= l;
    fz /= l;
    const C = O;
    let cx = X0.x,
      cy = X0.y,
      cz = X0.z;
    if (floor) {
      fx = floor.f[0];
      fz = floor.f[1];
      const d = (lip[0] - floor.o[0]) * fx + (lip[2] - floor.o[2]) * fz + 0.022 * S;
      while (start < floor.n - 2 && floor.d[start] < d) start++;
      const i = start * 3;
      C.set(floor.p[i], floor.p[i + 1], floor.p[i + 2]);
      cx = fz;
      cy = 0;
      cz = -fx;
    } else {
      const s = this.sway;
      s[0] = damp(s[0], -vx * 0.22, 5, dt);
      s[1] = damp(s[1], -vz * 0.22, 5, dt);
      C.set(lip[0] + fx * 0.02 * S + s[0], lip[1] - 0.24 * S, lip[2] + fz * 0.02 * S + s[1]);
    }
    const drop = Math.max(0.02 * S, lip[1] - C.y),
      a = Math.min((floor ? 0.036 : 0.017) * S, drop * 0.5), // on the stairs it leaves the mouth in a bow, elsewhere it simply hangs
      p1x = lip[0] + T0.x * a,
      p1y = lip[1] + T0.y * a * 0.6,
      p1z = lip[2] + T0.z * a,
      back = floor ? 0.05 * S : 0,
      p2x = C.x - fx * back,
      p2y = C.y + (floor ? 0.03 * S : drop * 0.8),
      p2z = C.z - fz * back;
    for (let i = 1; i <= 14; i++) {
      const u = i / 14,
        w = 1 - u,
        b0 = w * w * w,
        b1 = 3 * w * w * u,
        b2 = 3 * w * u * u,
        b3 = u * u * u,
        e = ss(0.2, 0.9, u);
      add(
        b0 * lip[0] + b1 * p1x + b2 * p2x + b3 * C.x,
        b0 * lip[1] + b1 * p1y + b2 * p2y + b3 * C.y,
        b0 * lip[2] + b1 * p1z + b2 * p2z + b3 * C.z,
        lerp(X0.x, cx, e),
        lerp(X0.y, cy, e),
        lerp(X0.z, cz, e),
      );
    }
    const air = W[(n - 1) * 7 + 6];
    this.hang = air - inner; //   from the lip to where it touches down
    this.from = floor ? floor.a[start] : 0;
    if (floor) {
      for (let i = start + 1; i < floor.n && n < 399; i++) {
        add(floor.p[i * 3], floor.p[i * 3 + 1], floor.p[i * 3 + 2], cx, cy, cz);
        if (W[(n - 1) * 7 + 6] > inner + this.laid + 0.05) break;
      }
      if (this.mode === 'roll' && this.on) {
        const at = floor.a[start] + Math.max(0, inner + this.laid - air);
        while (this.step < floor.marks.length && floor.marks[this.step] < at) {
          if (floor.marks[this.step] > floor.a[start]) this.on(this.step, floor);
          this.step++;
        }
      }
    }
    this.n = n;
    this.weave(inner, S);
  }
  /** The skin over it. */
  weave(inner, S) {
    const W = this.way,
      P = this.geo.attributes.position.array,
      G = this.geo.attributes.normal.array,
      rest = Math.max(0, this.total - this.laid),
      M = inner + this.total, //  all of it, from root to tip
      flat = inner + this.laid,
      coil = rest > 0.02 * S,
      n1 = N - (coil ? COIL : TIP),
      tip = 0.034 * S,
      h = THICK * S,
      r0 = 0.0052 * S,
      R0 = Math.sqrt((rest * h) / PI + r0 * r0),
      turns = (TAU / h) * (R0 - r0);
    let at = 0;
    const ring = this.ring ?? (this.ring = new Float32Array((N + 1) * 11)); // place, along, across, how much is left to the tip, thinner
    const place = (s, i) => {
      while (at < this.n - 2 && W[(at + 1) * 7 + 6] < s) at++;
      const a = at * 7,
        b = a + 7,
        u = clamp((s - W[a + 6]) / Math.max(1e-6, W[b + 6] - W[a + 6]), 0, 1.5),
        o = i * 11;
      for (let q = 0; q < 3; q++) ring[o + q] = lerp(W[a + q], W[b + q], u);
      for (let q = 3; q < 6; q++) ring[o + q + 3] = lerp(W[a + q], W[b + q], Math.min(1, u));
    };
    const laid = coil ? flat : Math.max(0.004, flat - tip);
    for (let j = 0; j <= n1; j++) {
      const s = (laid * j) / n1;
      place(s, j);
      ring[j * 11 + 9] = M - s;
    }
    if (!coil)
      for (let j = 1; j <= TIP; j++) {
        const u = j / TIP,
          s = laid + tip * (1 - (1 - u) ** 2) * 0.999;
        place(s, n1 + j);
        ring[(n1 + j) * 11 + 9] = Math.max(0, flat - s);
      }
    const last = coil ? n1 : N;
    for (let j = 0; j <= last; j++) {
      const a = Math.max(0, j - 1) * 11,
        b = Math.min(last, j + 1) * 11,
        o = j * 11;
      T.set(ring[b] - ring[a], ring[b + 1] - ring[a + 1], ring[b + 2] - ring[a + 2]).normalize();
      ring[o + 3] = T.x;
      ring[o + 4] = T.y;
      ring[o + 5] = T.z;
    }
    if (coil) {
      const o = n1 * 11;
      T0.set(ring[o + 3], ring[o + 4], ring[o + 5]);
      X0.set(ring[o + 6], ring[o + 7], ring[o + 8]);
      X0.addScaledVector(T0, -X0.dot(T0)).normalize();
      Y0.crossVectors(T0, X0);
      O.set(ring[o], ring[o + 1], ring[o + 2]).addScaledVector(Y0, R0);
      for (let j = 1; j <= COIL; j++) {
        const th = turns * (j / COIL) ** 1.9,
          r = R0 - (th * h) / TAU,
          c = Math.cos(th),
          s = Math.sin(th),
          q = (n1 + j) * 11;
        ring[q] = O.x + r * (-Y0.x * c + T0.x * s);
        ring[q + 1] = O.y + r * (-Y0.y * c + T0.y * s);
        ring[q + 2] = O.z + r * (-Y0.z * c + T0.z * s);
        ring[q + 3] = T0.x * c + Y0.x * s;
        ring[q + 4] = T0.y * c + Y0.y * s;
        ring[q + 5] = T0.z * c + Y0.z * s;
        ring[q + 6] = X0.x;
        ring[q + 7] = X0.y;
        ring[q + 8] = X0.z;
        ring[q + 9] = Math.max(0, ((r * r - r0 * r0) * PI) / h);
      }
    }
    for (let j = 0; j <= N; j++) {
      const o = j * 11,
        left = ring[o + 9];
      T.set(ring[o + 3], ring[o + 4], ring[o + 5]);
      X.set(ring[o + 6], ring[o + 7], ring[o + 8]);
      X.addScaledVector(T, -X.dot(T)).normalize();
      Y.crossVectors(T, X);
      const e = clamp(1 - left / tip),
        w =
          HALF *
          S *
          Math.max(0.04, Math.sqrt(Math.max(0, 1 - e * e))) *
          lerp(0.62, 1, ss(inner * 0.5, inner * 1.5, M - left)) *
          (1 + 0.035 * Math.sin((M - left) * 21)),
        t = h * lerp(1, 0.45, e * e) * 0.5;
      for (let i = 0; i < K; i++) {
        const c = RIM[i * 2],
          s = RIM[i * 2 + 1],
          groove = s > 0 ? 0.42 * Math.exp(-((c / 0.3) ** 2)) * (1 - e) : 0,
          x = c * w,
          y = s * t * (1 - groove) - 0.09 * w * c * c;
        const q = (j * K + i) * 3;
        P[q] = ring[o] + X.x * x + Y.x * y;
        P[q + 1] = ring[o + 1] + X.y * x + Y.y * y;
        P[q + 2] = ring[o + 2] + X.z * x + Y.z * y;
        // rounder than it is: light runs along a wet tongue in one long line
        v.copy(X)
          .multiplyScalar(c * 0.75 - (s > 0 ? 0.55 * groove * Math.sign(c) * Math.min(1, Math.abs(c) * 3) : 0))
          .addScaledVector(Y, s + (Math.abs(c) > 0.9 ? 0.25 : 0))
          .addScaledVector(T, e * 0.5)
          .normalize();
        const z = (j * K + i) * 4;
        G[z] = v.x * 127;
        G[z + 1] = v.y * 127;
        G[z + 2] = v.z * 127;
      }
    }
    const A = this.geo.attributes;
    A.position.needsUpdate = A.normal.needsUpdate = true;
    const m = Math.round(n1 * 0.55) * 11,
      z = (coil ? n1 : N) * 11;
    for (let q = 0; q < 3; q++) {
      this.mid[q] = ring[m + q];
      this.end[q] = ring[z + q];
    }
    this.geo.boundingSphere.center.set(ring[0], ring[1], ring[2]);
  }
}
const PI = Math.PI,
  RIM = Array.from({ length: K }, (_, i) => [Math.cos((i / K) * TAU), Math.sin((i / K) * TAU)]).flat();

/** The floor for it: points [x, y, z] in the world that it has to pass over, from the dog's paws outward; marks: numbers of those points that count as steps. Rounds the corners. */
export function floorLine(points, marks = []) {
  const p = [],
    a = [],
    d = [],
    at = [],
    o = points[0],
    e = points[points.length - 1],
    l = Math.hypot(e[0] - o[0], e[2] - o[2]) || 1,
    f = [(e[0] - o[0]) / l, (e[2] - o[2]) / l];
  for (let i = 0; i + 1 < points.length; i++) {
    const A = points[Math.max(0, i - 1)],
      B = points[i],
      C = points[i + 1],
      D = points[Math.min(points.length - 1, i + 2)],
      w = Math.max(2, Math.ceil(Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2]) / 0.012));
    if (marks.includes(i)) at.push(a.length);
    for (let j = 0; j < w; j++) {
      const u = j / w,
        q = [0, 1, 2].map(
          (k) =>
            0.5 *
            (2 * B[k] +
              (C[k] - A[k]) * u +
              (2 * A[k] - 5 * B[k] + 4 * C[k] - D[k]) * u * u +
              (3 * B[k] - A[k] - 3 * C[k] + D[k]) * u * u * u),
        ),
        m = a.length;
      a.push(m ? a[m - 1] + Math.hypot(q[0] - p[m * 3 - 3], q[1] - p[m * 3 - 2], q[2] - p[m * 3 - 1]) : 0);
      p.push(...q);
      d.push((q[0] - o[0]) * f[0] + (q[2] - o[2]) * f[1]);
    }
  }
  return { p: new Float32Array(p), a, d, n: a.length, o, f, marks: at.map((i) => a[i]) };
}
