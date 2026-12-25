import { InstancedMesh, SphereGeometry, ShaderMaterial, Vector3, Vector4, Matrix4, Quaternion } from 'three';
import { clamp } from '../../../core/random.js';

// The bubble of air every filled globe keeps under its crown. It slides to the highest place, with a spring in it, and a hard shake
// breaks it into beads that find each other again. From outside the glass shader draws it (it lies flat against the wall there); from
// inside it is a small lens of its own. All positions are offsets from the crown, in radians.
const LEAN = 0.4,
  SIZE = 0.052; // it keeps a little to the side of whoever is looking, where it can be seen, and follows them slowly round the crown
const Y = new Vector3(0, 1, 0);

export class Bubble {
  constructor(ctx) {
    this.ctx = ctx;
    this.side = { x: 0, z: LEAN };
    this.at = [0, 9.6, 1.2];
    this.beads = [0, 1, 2].map((i) => ({ x: 0, z: LEAN, vx: 0, vz: 0, r: i ? 0 : SIZE, w: 0, wv: 0 })); // r radius, w wobble of the outline
    this.u = { value: this.beads.map(() => new Vector4(0, 1, 0, 0)) };
    this.look = { value: new Vector4(0, 0, 0, 0) }; // stretch along x, z; -; wobble
    const m = (this.mat = new ShaderMaterial({
      name: 'bubble',
      transparent: true,
      depthWrite: false,
      uniforms: { uRoomLight: { value: new Vector3(0.5, 0.8, -0.3) }, uSky: ctx.u.uSkyColor },
      vertexShader:
        'varying vec3 n, v; void main(){ vec4 w = modelMatrix*instanceMatrix*vec4(position,1.); n = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*(normal/vec3(1.,.16,1.))); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader:
        'varying vec3 n, v; uniform vec3 uRoomLight, uSky; void main(){ vec3 N = normalize(n), V = normalize(v); float c = abs(dot(N,V)), rim = pow(1.-c, 2.2), edge = smoothstep(.0,.22,c); vec3 H = normalize(V + normalize(uRoomLight)); float g = pow(max(dot(N,H),0.), 90.); vec3 col = uSky*(.35 + 1.1*rim)*edge + vec3(1.4,1.35,1.25)*g; gl_FragColor = vec4(col, clamp(.06 + .75*rim + g, 0., .92)); }',
    }));
    this.mesh = new InstancedMesh(new SphereGeometry(1, 56, 24), m, 3);
    this.mesh.name = 'bubble';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 6;
    ctx.scene.add(this.mesh);
  }
  update(dt) {
    const { ctx, beads } = this,
      g = ctx.gravity,
      e = ctx.shaker.energy || 0,
      t = ctx.engine.time,
      up = Math.max(0.35, -g.y / (g.length() || 1)),
      k = 1.5 / up / (g.length() || 1);
    const p = ctx.camera.position;
    if (!ctx.view.inside) {
      const h = Math.hypot(p.x, p.z) || 1,
        lean = LEAN * clamp(1.25 * (h / p.length()) ** 2);
      this.side.x += ((p.x / h) * lean - this.side.x) * Math.min(1, dt * 0.9);
      this.side.z += ((p.z / h) * lean - this.side.z) * Math.min(1, dt * 0.9);
    }
    const tx = clamp(-g.x * k, -0.75, 0.75) + this.side.x + 0.006 * Math.sin(t * 0.21) + 0.004 * Math.sin(t * 0.53 + 1),
      tz = clamp(-g.z * k, -0.75, 0.75) + this.side.z + 0.005 * Math.sin(t * 0.17 + 2);
    dt = Math.min(dt, 0.05);
    const n = beads.filter((b) => b.r > 0).length;
    if (e > 0.55 && n === 1 && !ctx.calm && !(this.whole > t)) {
      // it breaks: volume is kept
      const a = Math.random() * 6.28,
        parts = Math.random() < 0.55 ? [0.62, 0.38] : [0.48, 0.32, 0.2],
        v = beads[0];
      parts.forEach((p, i) => {
        const b = beads[i],
          q = a + (i * 6.28) / parts.length;
        b.x = v.x + 0.03 * Math.cos(q);
        b.z = v.z + 0.03 * Math.sin(q);
        b.vx = v.vx + 0.9 * Math.cos(q);
        b.vz = v.vz + 0.9 * Math.sin(q);
        b.r = SIZE * Math.sqrt(p);
        b.wv = 5;
      });
      this.apart = t + 1.6;
    }
    for (let i = 0; i < 3; i++) {
      const b = beads[i];
      if (!b.r) continue;
      const s = i * 2.1,
        stir = e * e * 7; // spring, drag, and the churning water
      b.vx += ((tx - b.x) * 15 - b.vx * 3.1 + stir * Math.sin(t * 5.3 + s)) * dt;
      b.vz += ((tz - b.z) * 15 - b.vz * 3.1 + stir * Math.cos(t * 4.7 + s * 1.7)) * dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      const d = Math.hypot(b.x, b.z);
      if (d > 0.85) {
        b.x *= 0.85 / d;
        b.z *= 0.85 / d;
      }
      b.wv += (-b.w * 160 - b.wv * 5 + Math.hypot(b.vx, b.vz) * 6 * Math.sin(t * 11 + s)) * dt;
      b.w = clamp(b.w + b.wv * dt, -0.35, 0.35);
      // two beads touch, hesitate, and are one with a shiver
      for (let j = 0; j < i; j++) {
        const o = beads[j];
        if (!o.r || !b.r) continue;
        const dx = b.x - o.x,
          dz = b.z - o.z,
          l = Math.hypot(dx, dz) || 1e-4,
          touch = (b.r + o.r) * 0.92;
        if (l < touch) {
          if (t > (this.apart || 0) && e < 0.35) {
            const m = b.r * b.r + o.r * o.r,
              f = (b.r * b.r) / m;
            o.x += dx * f;
            o.z += dz * f;
            o.vx += (b.vx - o.vx) * f;
            o.vz += (b.vz - o.vz) * f;
            o.r = Math.sqrt(m);
            o.wv += 4.5;
            b.r = 0;
          } else {
            const p = ((touch - l) * 9 * dt) / l;
            b.vx += dx * p * 20;
            b.vz += dz * p * 20;
            o.vx -= dx * p * 20;
            o.vz -= dz * p * 20;
          }
        }
      }
    }
    const inside = ctx.view.inside;
    this.mesh.visible = inside;
    let c = 0;
    beads.forEach((b, i) => {
      const l = 1 / Math.hypot(b.x, 1, b.z),
        d = this.u.value[i].set(b.x * l, l, b.z * l, b.r);
      if (!i) {
        this.at[0] = d.x * 9.66;
        this.at[1] = d.y * 9.66;
        this.at[2] = d.z * 9.66;
      }
      if (inside && b.r) {
        V.set(d.x, d.y, d.z);
        Q.setFromUnitVectors(Y, V);
        M.compose(V.multiplyScalar(9.64), Q, S.set(b.r * 10 * (1 + b.w), b.r * 1.7, b.r * 10 * (1 - b.w)));
        this.mesh.setMatrixAt(c++, M);
      }
    });
    if (inside) {
      this.mesh.count = c;
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    const b = beads[0],
      sp = Math.hypot(b.vx, b.vz);
    this.look.value.set(sp > 1e-4 ? b.vx / sp : 1, sp > 1e-4 ? b.vz / sp : 0, clamp(sp * 0.5, 0, 0.35), b.w);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.mesh.dispose();
  }
}
const V = new Vector3(),
  Q = new Quaternion(),
  S = new Vector3(),
  M = new Matrix4();
