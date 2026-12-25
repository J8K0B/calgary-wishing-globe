import { BufferAttribute, BufferGeometry, Mesh, RingGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { clamp, smoothstep } from '../../core/random.js';

// What the tiny globe stands on: the lacquer of the big one, its gold waves and its sheep, and the brass plate with the visitor's
// name, K times smaller. The same points, the same shaders, the same numbers, so whatever befalls the big base befalls this one:
// another lacquer, a new name, a light that runs over the letters. Only the table is another: red felt instead of wood.
//
// The stall has a simple base there, which is all one sees from farther off. It steps aside while this one stands in its place.
const NAMES = ['base', 'brass'];
const vertex = (code) => /* glsl */ `
uniform vec3 uEye;
#define cameraPosition uEye
#define modelMatrix mat4(1.)
#define viewMatrix modelViewMatrix
${code}`;
const fragment = (code) => /* glsl */ `
uniform vec3 uEye; uniform float uOpen;
#define cameraPosition uEye
#define main bigBase
${code.replace(/const vec3 WOOD = vec3\([^)]*\)/, 'const vec3 WOOD = vec3(.38,.018,.014)')}
#undef main
void main(){ bigBase(); gl_FragColor.a *= uOpen; }`;

/** The dark on the felt round its foot, and under it, where one looks in through the cloud-shaped openings. It ends where the step does: a finger's breadth further on there is only air. In units of the big globe. */
const RING = [4, 18],
  FLOOR = -8.06,
  EDGE = 9;
const shade = (uOpen, front) =>
  new Mesh(
    new RingGeometry(...RING, 40).rotateX(-Math.PI / 2).translate(0, FLOOR, 0),
    new ShaderMaterial({
      name: 'globelet:shade',
      transparent: true,
      depthWrite: false,
      uniforms: { uOpen, uFront: { value: new Vector2(Math.sin(front), Math.cos(front)) } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader:
        'varying vec2 vP; uniform vec2 uFront; uniform float uOpen; void main(){ float r = max(0., length(vP) - 11.)/7.; gl_FragColor = vec4(.04, .002, .002, .93*pow(max(0., 1. - r), 2.6)*(1. - smoothstep(0., .5, dot(vP, uFront) - EDGE))*uOpen); }'.replace(
          'EDGE',
          EDGE.toFixed(1),
        ),
    }),
  );

/** The same points, fewer triangles: every second column of what is turned on the lathe (there the points lie in rows, each once round), and nothing that faces the wall behind. */
function lighter(g, front) {
  const { uv, position: p } = g.attributes,
    a = g.index.array,
    n = p.count,
    out = [],
    back = g.name === 'base' ? -0.8 : -0.62;
  let cols = 1,
    turned = 0;
  if (g.name === 'base') {
    while (cols < n && uv.getX(cols) > uv.getX(cols - 1)) cols++;
    while (turned + cols <= n && uv.getX(turned) < -3.14 && uv.getX(turned + cols - 1) > 3.14) turned += cols;
  }
  const into = (i) => {
      if (i >= turned) return i;
      const c = i % cols;
      return c & 1 && c < cols - 1 ? i - 1 : i;
    },
    x = Math.sin(front),
    z = Math.cos(front);
  for (let i = 0; i < a.length; i += 3) {
    const [q, r, s] = [into(a[i]), into(a[i + 1]), into(a[i + 2])];
    if (q === r || r === s || s === q) continue;
    const mx = p.getX(q) + p.getX(r) + p.getX(s),
      mz = p.getZ(q) + p.getZ(r) + p.getZ(s);
    if (mx * x + mz * z > back * Math.hypot(mx, mz)) out.push(q, r, s);
  }
  const l = new BufferGeometry();
  for (const k in g.attributes) l.setAttribute(k, g.attributes[k]);
  l.setIndex(new BufferAttribute(n < 65536 ? new Uint16Array(out) : new Uint32Array(out), 1));
  l.boundingSphere = g.boundingSphere;
  return l;
}

export class Foot {
  /** shop: the stall as the stage knows it. */
  constructor(ctx, at, K, front, shop) {
    Object.assign(this, {
      ctx,
      at,
      K,
      front,
      shop,
      parts: null,
      ready: false,
      held: false,
      open: 0,
      cut: null,
      own: { uEye: { value: new Vector3() }, uOpen: { value: 0 } },
    });
    const found = NAMES.map((n) => ctx.room.children.find((o) => o.name === n));
    this.models = found.every((o) => o?.material?.isShaderMaterial) ? found.map((o) => [o, lighter(o.geometry, front)]) : [];
  }

  /** Ask for it while the visitor is still on the way. The shaders are translated in the background. */
  prepare() {
    if (this.parts || !this.models.length) return;
    const { ctx, at, K, own, front } = this,
      { renderer, engine, camera, scene } = ctx;
    this.parts = this.models.map(([o, geometry]) => {
      const { name, vertexShader, fragmentShader, uniforms, defines, side } = o.material;
      const m = new Mesh(
        geometry,
        new ShaderMaterial({
          name: `globelet:${name}`,
          side,
          defines: { ...defines },
          uniforms: { ...uniforms, ...own },
          vertexShader: vertex(vertexShader),
          fragmentShader: fragment(fragmentShader),
          transparent: true,
        }),
      );
      m.name = `globelet-${o.name}`;
      m.renderOrder = 6;
      return m;
    });
    this.shade = shade(own.uOpen, front);
    this.shade.name = 'globelet-shade';
    this.shade.renderOrder = 5;
    this.parts.push(this.shade);
    for (const m of this.parts) {
      m.visible = m.matrixAutoUpdate = m.frustumCulled = false;
      m.position.set(...at);
      m.scale.setScalar(1 / K);
      m.updateMatrix();
      scene.add(m);
    }
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(engine.inner);
    Promise.all(this.parts.map((m) => renderer.compileAsync(m, camera, scene))).then(
      () => {
        this.ready = true;
      },
      () => {},
    );
    renderer.setRenderTarget(old);
  }
  /** Before each picture. on: near enough to tell the difference. eye: where the camera would stand before the big globe. */
  update(dt, on, eye) {
    const { own, parts, ctx, shop } = this,
      was = this.open;
    this.hold(on && ctx.quality.s.triangles > 4e5);
    if (!this.ready) return;
    on &&= shop?.shown === 2 && !!shop.geos[2];
    const k = (this.open = ctx.flags.still ? +on : clamp(was + (on ? dt : -dt) / 0.35));
    if (!k && !was) return;
    own.uOpen.value = smoothstep(0, 1, k);
    own.uEye.value.copy(eye.position);
    for (const m of parts) m.visible = k > 0;
    if (k >= 1 !== was >= 1) this.#clear(k >= 1);
  }
  /** The stage saves where things crowd, but not here, or the base would change to and fro. */
  hold(on) {
    const { shop } = this;
    if (shop && on !== this.held && (!on || shop.force == null)) shop.force = (this.held = on) ? 2 : null;
  }
  /** Put the simple base away: its triangles go to the end of the stall's list, where they can be left out. */
  #clear(away) {
    const g = this.shop.geos[2];
    if (this.cut?.g !== g) {
      const { at } = this,
        a = g.index.array,
        p = g.attributes.position,
        stay = [],
        go = [],
        r = 0.0635,
        mine = (i) => Math.hypot(p.getX(i) - at[0], p.getZ(i) - at[2]) < r && Math.abs(p.getY(i) - at[1] + 0.0325) < 0.0135;
      for (let i = 0; i < a.length; i += 3) (mine(a[i]) && mine(a[i + 1]) && mine(a[i + 2]) ? go : stay).push(a[i], a[i + 1], a[i + 2]);
      this.cut = { g, n: stay.length };
      a.set(stay);
      a.set(go, stay.length);
      g.index.needsUpdate = true;
    }
    g.setDrawRange(0, away ? this.cut.n : Infinity);
  }
  dispose() {
    if (this.cut) this.#clear(false);
    this.hold(false);
    this.ready = false;
    for (const m of this.parts || []) {
      m.removeFromParent();
      m.material.dispose();
    }
    this.shade?.geometry.dispose();
    // the points belong to the big base
    for (const [, g] of this.models) {
      for (const k of Object.keys(g.attributes)) g.deleteAttribute(k);
      g.dispose();
    }
  }
}
