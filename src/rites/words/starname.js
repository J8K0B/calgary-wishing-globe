import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial, Sphere, Vector3 } from 'three';
import { DOME_R } from '../../core/astro.js';
import { SHOW } from '../../core/ink.js';
import { angleDelta, clamp, hashString, makeRng, smoothstep, TAU } from '../../core/random.js';

// A name written on the sky in stars. The word is lettered on a hidden sheet, stars are strewn where the ink is, and the sheet is laid against the dome above
// the mountains, on the side the visitor is looking at. It appears from left to right as a hand would write it, stays a while, and then comes down as snow.
//
//   const stars = new StarName(ctx);     await stars.write('Riley')     stars.update(dt)     stars.on
const WRITE = 5.2, // seconds
  STAY = 13,
  FALL = 6,
  MOST = 640, //      stars
  UP = 0.52, //       how high it stands, in radians
  ROOM = 0.25; //     and how far from the moon
const VERT = /* glsl */ `
attribute vec4 aStar; uniform float uTime, uHalf, uPen, uFall, uCalm; varying vec4 vC;
void main(){
  float wait = uPen - aStar.y, born = smoothstep(0., .016, wait), fresh = exp(-max(wait, 0.)*16.), f = clamp(uFall*1.55 - aStar.z*.55, 0., 1.);
  vec3 p = position; p.y -= f*f*2.6; p.x += f*.35*sin(aStar.z*40. + uTime*.8); p.z += f*(.9 + .3*cos(aStar.z*57. + uTime*.7));
  float tw = 1. - uCalm*(.20 + .20*sin(uTime*(1.7 + 2.4*aStar.z) + aStar.z*61.));
  // as large as they are far apart, on any screen: that keeps them stars, and keeps the letters letters
  gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.); float px = aStar.x*uHalf*projectionMatrix[1][1]/gl_Position.w*(1. + 1.4*fresh)*(1. - .35*f); gl_PointSize = clamp(px, 2.2, 30.);
  vec3 c = mix(vec3(.80,.88,1.), vec3(1.,.90,.70), step(.55, aStar.w)*.8); vC = vec4(c*(tw + 1.6*fresh)*min(1., px/2.2)*1.9, born*(1. - f*f));
}`;
const FRAG = /* glsl */ `
varying vec4 vC; void main(){ vec2 q = gl_PointCoord*2. - 1.; float r = length(q); if (r > 1.) discard; float core = 1. - smoothstep(.18, .62, r), halo = pow(max(1. - r, 0.), 2.6)*.45; gl_FragColor = vec4(vC.rgb*(core + halo)*vC.a, 1.); }`;

export class StarName {
  constructor(ctx) {
    this.ctx = ctx;
    this.t = -1;
    const v = (value) => ({ value });
    this.u = { uTime: ctx.u.uTime, uHalf: v(1), uPen: v(0), uFall: v(0), uCalm: v(1) };
    this.mat = new ShaderMaterial({
      name: 'star-name',
      uniforms: this.u,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    // it hangs in the scene from the beginning, unseen, so that nothing has to be made ready when somebody types
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage));
    g.setAttribute('aStar', new BufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage));
    g.boundingSphere = new Sphere(new Vector3(), 10);
    const p = (this.points = new Points(g, this.mat));
    p.name = 'star-name';
    p.frustumCulled = false;
    p.renderOrder = -28;
    p.matrixAutoUpdate = false;
    p.visible = false;
    ctx.scene.add(p);
  }
  get on() {
    return this.t >= 0;
  }
  get seconds() {
    return WRITE + STAY + FALL;
  }
  /** Strew stars where there is ink: [u, v, order] with u across (-.5 to .5 of the width) and v up. */
  async #strew(name) {
    await this.ctx.ink.loadGlyphs(name, SHOW);
    const size = 210,
      c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
      font = `400 ${size}px ${SHOW}`;
    c.font = font;
    const wide = Math.max(size * 0.6, c.measureText(name).width),
      W = (c.canvas.width = Math.ceil(wide + 80)),
      H = (c.canvas.height = Math.ceil(size * 1.6));
    c.font = font;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.lineWidth = 3;
    c.fillText(name, W / 2, H / 2);
    c.strokeText(name, W / 2, H / 2);
    const a = c.getImageData(0, 0, W, H).data,
      r = makeRng(hashString(`stars:${name}`)),
      ink = (x, y) => a[((y | 0) * W + (x | 0)) * 4 + 3] > 120;
    let area = 0;
    for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) if (ink(x, y)) area += 16;
    const cell = Math.max(6.2, Math.sqrt(area / MOST) * 1.09),
      out = [];
    for (let y = 0, j = 0; y < H; y += cell * 0.87, j++)
      for (let x = (j % 2) * cell * 0.5; x < W; x += cell) {
        const X = x + r.range(-0.24, 0.24) * cell,
          Y = y + r.range(-0.24, 0.24) * cell;
        if (X >= 0 && Y >= 0 && X < W && Y < H && ink(X, Y)) out.push([X / W - 0.5, (0.5 - Y / H) * (H / W), X / W]);
      }
    return { stars: out.slice(0, MOST), r, letters: wide / size };
  }
  /** How high to write: never across the moon, but above it, or below when it stands high. */
  #clear(middle, wide) {
    const [x, y, z] = this.ctx.sky.moonAt ?? [0, -1, 0],
      high = Math.atan2(y, Math.hypot(x, z)),
      aside = Math.abs(angleDelta(middle, Math.atan2(x, z))) * Math.cos(high);
    if (high < -0.05 || aside > wide / 2 + 0.1 || Math.abs(high - UP) > ROOM) return UP;
    return high < 0.62 ? Math.min(0.86, high + ROOM) : high - ROOM;
  }
  async write(name) {
    const { stars, r, letters } = await this.#strew(name);
    if (!stars.length) return false;
    const { ctx, points } = this,
      e = ctx.camera.position,
      A = Math.atan2(e.x, e.z),
      R = DOME_R - 0.1,
      width = clamp(letters * 4.6, 5.4, 13.8),
      up = this.#clear(A + Math.PI, width / R),
      { position: P, aStar: S } = points.geometry.attributes;
    stars.forEach(([u, v, s], i) => {
      const h = up + (v * width) / R,
        a = A + Math.PI - (u * width) / (R * Math.cos(up)),
        big = r();
      P.setXYZ(i, Math.sin(a) * Math.cos(h) * R, Math.sin(h) * R, Math.cos(a) * Math.cos(h) * R);
      S.setXYZW(i, big > 0.9 ? r.range(0.125, 0.19) : r.range(0.066, 0.108), clamp(s * 0.95 + r.range(-0.02, 0.05)), r(), r());
    });
    P.needsUpdate = S.needsUpdate = true;
    points.geometry.setDrawRange(0, stars.length);
    points.rotation.y = 0;
    points.updateMatrix();
    points.visible = true;
    this.t = 0;
    this.u.uPen.value = 0;
    this.u.uFall.value = 0;
    this.from = A;
    this.turn = 0;
    ctx.audio.play('spark', { gain: 0.5, rate: 0.75 });
    return true;
  }
  update(dt) {
    if (!this.on) return;
    const { ctx, u, points } = this;
    this.t += dt;
    const { t } = this;
    u.uPen.value = (t / WRITE) * 1.02 * (0.86 + 0.14 * smoothstep(0, 1, t / WRITE));
    u.uFall.value = clamp((t - WRITE - STAY) / FALL);
    u.uCalm.value = ctx.calm ? 0.3 : 1;
    // the globe turns by itself when nobody holds it: the name comes along, a little late, so that it can be read to the end
    const e = ctx.camera.position,
      off = Math.atan2(e.x, e.z) - this.from - this.turn,
      lag = off - Math.round(off / TAU) * TAU,
      over = Math.sign(lag) * Math.max(0, Math.abs(lag) - 0.1);
    if (over) {
      this.turn += over * (1 - Math.exp(-dt * 1.4));
      points.rotation.y = this.turn;
      points.updateMatrix();
    }
    u.uHalf.value = ctx.engine.H / 2;
    if (t > this.seconds) this.stop();
  }
  stop() {
    this.t = -1;
    this.points.visible = false;
  }
  dispose() {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}
