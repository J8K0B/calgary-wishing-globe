import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3 } from 'three';
import { DOME_R, HORIZON_Y } from '../../core/astro.js';
import { extend } from '../../core/services.js';
import { GLSL_NOISE } from '../../core/glsl.js';
import { LAYER } from '../../core/layers.js';
import { clamp, damp, smoothstep } from '../../core/random.js';
import { GLSL_CLOUDS } from './clouds.glsl.js';

// Northern lights. After dark a finger that runs across the sky leaves curtains behind it: green at the hem, violet above. They wave, wander and fade within
// a minute. A short stroke only wakes a shimmer, a long one the whole curtain. On rare nights they come by themselves.
//
//   ctx.sky.aurora.level                    0..1, how much of it is in the sky
//   ctx.sky.aurora.paint({ u, v } | { at }) one more point of a stroke, by its place on the screen or in the world; lift() ends the stroke
//   ctx.sky.aurora.raise(seconds)           curtains over the mountains, without a hand; resolves when they are gone
//
// One ribbon of N posts goes round and round: each stroke takes the oldest ones. A post knows where it stands on the dome, which way the stroke ran there, when
// it was put there, how bright it is and how far along the ribbon it stands. The ribbon lies in folds, like a curtain on a rail: where it turns back on itself one
// looks through it lengthwise, and there it is brightest. One draw call, and one in the river's mirror, only while there is something to see.
const N = 300,
  ROWS = 6,
  STEP = 0.13, //     distance between two posts on the dome
  SOFT = 15, //       posts over which a stroke thins out at its head
  R = DOME_R - 0.09,
  HANGS = 34,
  FADES = 58; //      seconds: how long they hang, and when they are gone

const VS = /* glsl */ `
attribute vec3 aPost, aWay; attribute vec4 aLook; uniform float uTime, uLively; varying vec4 vP; varying vec3 vW; varying float vFold;
${GLSL_NOISE}
void main(){
  float v = position.y, s = aLook.z, t = uTime*uLively, age = uTime - aLook.x;
  vec3 n = normalize(aPost), T = aWay;
  float wide = .25 + .75*smoothstep(.25, .75, vnoise(vec2(s*.21 - t*.012, 7.))), p1 = s*1.42 - t*.085 + 3.*vnoise(vec2(s*.27, t*.021)), p2 = s*3.7 + t*.14 + 2.*vnoise(vec2(s*.8, 9. + t*.03));
  float along = wide*.86*sin(p1) + .13*sin(p2), lift = wide*.26*cos(p1 + .5) + .06*cos(p2) + .34*(vnoise(vec2(s*.33 + 11., t*.026)) - .5);
  float run = 1. + wide*.86*1.42*cos(p1) + .13*3.7*cos(p2);
  vFold = min(1./(abs(run) + .30), 2.6);
  // it leans with the lines of the field and grows thin toward the crown
  float tall = .30 + .20*vnoise(vec2(s*.45 + 4., t*.03));
  n = normalize(n + (T*along + vec3(0., lift, 0.))/${R.toFixed(3)}*(1. - .35*v)); vec3 m = normalize(n + (vec3(0., 1., 0.) - n*n.y)*v*tall*1.25 + vec3(-.05, 0., .03)*v);
  vP = vec4(s, v, aLook.y*smoothstep(0., 1.3, age)*(1. - smoothstep(${HANGS}., ${FADES}., age + 7.*vnoise(vec2(s*.9, 3.)))), t); vW = m*${R.toFixed(3)};
  gl_Position = vP.z < .003 && aLook.x < 0. ? vec4(2., 2., 2., 1.) : projectionMatrix*viewMatrix*vec4(vW, 1.);
}`;
const FS = /* glsl */ `
varying vec4 vP; varying vec3 vW; varying float vFold; uniform float uDark;
${GLSL_NOISE}
${GLSL_CLOUDS}
void main(){
  float s = vP.x, v = vP.y, t = vP.w; if (vP.z < .003) discard;
  // rays: broad ones that wander, fine ones between them, every one of its own height
  float broad = vnoise(vec2(s*2.3 - t*.11, 3. + t*.07)), fine = vnoise(vec2(s*8.5 + 1.6*broad + t*.05, t*.19)), hair = vnoise(vec2(s*24. + t*.08, t*.27));
  float ray = smoothstep(.18, .95, broad*.46 + fine*.36 + hair*.18), body = .25 + .75*smoothstep(.25, .75, vnoise(vec2(s*.42 + t*.05, 31. + t*.04)));
  float tall = .30 + .85*broad*(.5 + .8*fine), h = v/tall, hem = smoothstep(0., .035 + .05*(1. - fine), v);
  float low = exp(-v*13.), high = exp(-h*1.55)*(1. - smoothstep(.62, 1., v));
  vec3 c = mix(vec3(.13, .95, .36), vec3(.05, .60, .48), smoothstep(.10, .55, h)); c = mix(c, vec3(.36, .13, .78), smoothstep(.30, 1.05, h));
  c = c*(high*(.16 + 1.25*ray*ray) + low*(.45 + .55*ray)) + vec3(.95, .20, .50)*exp(-v*v*1100.)*ray*ray*.55; // the lowest edge, where they are strongest, is pink
  float a = vP.z*uDark*hem*body*vFold*(1. - min(cloudCover(vW)*1.05, 1.))*smoothstep(${(HORIZON_Y + 0.1).toFixed(2)}, ${(HORIZON_Y + 1.6).toFixed(2)}, vW.y);
  gl_FragColor = vec4(c*a*.92, 1.);
}`;

export default {
  id: 'aurora',
  order: 42,
  init(ctx) {
    const { scene, camera, bus, u } = ctx,
      S = ctx.sky.uniforms;
    if (!S) return {};
    // ---- the ribbon
    const g = new BufferGeometry(),
      quad = new Float32Array(N * ROWS * 3),
      post = new Float32Array(N * ROWS * 3),
      way = new Float32Array(N * ROWS * 3),
      look = new Float32Array(N * ROWS * 4), // born, strength, place along the ribbon, -
      ix = [];
    for (let i = 0; i < N; i++)
      for (let j = 0; j < ROWS; j++) {
        const k = i * ROWS + j;
        quad[k * 3 + 1] = (j / (ROWS - 1)) ** 1.6;
        post[k * 3 + 1] = 1;
        look[k * 4] = -999;
        if (i < N - 1 && j < ROWS - 1) ix.push(k, k + ROWS, k + 1, k + 1, k + ROWS, k + ROWS + 1);
      }
    const attr = (name, array, size) => {
      const a = new BufferAttribute(array, size);
      if (name !== 'position') a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    attr('position', quad, 3);
    const aPost = attr('aPost', post, 3),
      aWay = attr('aWay', way, 3),
      aLook = attr('aLook', look, 4);
    g.setIndex(ix);
    const own = { uDark: { value: 0 }, uLively: { value: 1 } },
      mat = new ShaderMaterial({
        name: 'aurora',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        uniforms: { ...own, uTime: u.uTime, uCloud: S.uCloud, uCloudRun: S.uCloudRun, uLens: S.uLens, uRoof: S.uRoof },
        vertexShader: VS,
        fragmentShader: FS,
      });
    const mesh = new Mesh(g, mat);
    mesh.name = 'aurora';
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = -27;
    mesh.visible = false;
    mesh.layers.enable(LAYER.REFLECT);
    scene.add(mesh);

    // ---- posts
    const last = new Vector3(),
      soft = new Vector3(),
      p = new Vector3(),
      T = new Vector3(),
      full = new Float32Array(N); // how bright a post will be once the stroke has gone on
    let head = 0,
      run = 0,
      stroke = 0, //    posts of this stroke so far
      length = 0,
      newest = -999,
      level = 0;
    const strength = (i, k) => {
      for (let j = 0; j < ROWS; j++) look[(i * ROWS + j) * 4 + 1] = k;
    };
    function put(dir, bright, born = u.uTime.value) {
      const i = head,
        k = i * ROWS;
      full[i] = bright;
      for (let j = 0; j < ROWS; j++) {
        post.set([dir.x, dir.y, dir.z], (k + j) * 3);
        way.set([T.x, T.y, T.z], (k + j) * 3);
        look.set([born, 0, run, 0], (k + j) * 4);
      }
      head = (i + 1) % N;
      stroke++;
      // the ribbon thins out toward the hand that draws it, and so it ends in nothing wherever it is let go
      for (let q = 0; q <= SOFT && q < stroke && q <= i; q++) strength(i - q, full[i - q] * smoothstep(0, SOFT, q));
      if (!i) stroke = 1; // it goes on at the beginning of the ribbon
      if (head) {
        strength(head, 0); // nothing leads from here to an older stroke
        for (let j = 0; j < ROWS; j++) look[(head * ROWS + j) * 4] = -999;
      }
      aPost.needsUpdate = aWay.needsUpdate = aLook.needsUpdate = true;
      newest = Math.max(newest, born);
    }
    const lift = () => {
      stroke = 0;
    };
    /** One more point of a stroke, a direction from the middle of the globe. The hem hangs a little below the hand, and never at the crown. */
    function trace(dir) {
      const flat = Math.hypot(dir.x, dir.z) || 1e-3,
        e = clamp(Math.asin(clamp(dir.y, -1, 1)) - 0.2, 0.2, 0.52),
        c = Math.cos(e) / flat;
      q.set(dir.x * c, Math.sin(e), dir.z * c);
      if (!stroke) {
        soft.copy(last.copy(q));
        T.set(0, 0, 0);
        run += 3;
        length = 0;
        put(q, 0);
        return;
      }
      soft.lerp(q, 0.4).normalize();
      const d = soft.distanceTo(last) * R;
      if (d < STEP) return;
      const n = Math.min(24, Math.floor(d / STEP));
      T.subVectors(soft, last).normalize();
      for (let i = 1; i <= n; i++) {
        run += d / n;
        length += d / n;
        p.lerpVectors(last, soft, i / n).normalize();
        put(p, smoothstep(0, 2.2, length) * (0.4 + 0.6 * smoothstep(1.5, 6, length)));
      }
      last.copy(soft);
    }

    // ---- from the screen to the sky
    const eye = new Vector3(),
      ray = new Vector3(),
      q = new Vector3();
    /** The place on the dome behind a point of the screen, 0..1 with y up: a direction from the middle, or null. */
    function skyAt(uu, vv, out) {
      const [x, y] = ctx.view.inside ? [uu, vv] : ctx.glass.bend(uu, vv) || [uu, vv],
        P = camera.projectionMatrix.elements;
      eye.copy(camera.position);
      ray.set((x * 2 - 1) / P[0], (y * 2 - 1) / P[5], -1).transformDirection(camera.matrixWorld);
      const b = eye.dot(ray),
        w = b * b - eye.lengthSq() + R * R;
      if (w <= 0) return null;
      out.copy(eye).addScaledVector(ray, -b + Math.sqrt(w));
      return out.y > HORIZON_Y + 0.6 ? out : null;
    }
    const at = new Vector3(),
      dir = new Vector3();
    const dark = () => (ctx.sky.dark || 0) > 0.55 && (ctx.weather.mix?.gloom || 0) < 0.4 && (S.uRoof.value.y || 0) < 0.5;

    // ---- the hand. It turns the globe as always; what it does to the sky it does on the way
    const hand = { id: null, on: false, seen: 0, found: false },
      { canvas } = ctx.engine;
    const where = (e) => {
      const b = canvas.getBoundingClientRect();
      return skyAt((e.clientX - b.left) / b.width, 1 - (e.clientY - b.top) / b.height, at);
    };
    const down = (e) => {
      hand.id = null;
      if (!ctx.entered || !dark() || ctx.ceremony.busy || (e.pointerType === 'mouse' && e.button !== 0) || !e.isPrimary) return;
      if (!where(e) || !ctx.rig.sees(at, 0.5)) return;
      hand.id = e.pointerId;
      hand.on = hand.found = false;
    };
    const move = (e) => {
      if (hand.id !== e.pointerId) return;
      if (!where(e)) return;
      trace(dir.copy(at).normalize());
      if (!hand.found && length > 5.5) {
        hand.found = true;
        ctx.discover('aurora');
        ctx.audio.play('aurora', { at: at.toArray(), gain: 0.5 });
      }
    };
    const up = (e) => {
      if (hand.id !== e.pointerId) return;
      hand.id = null;
      lift();
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    // ---- without a hand
    let self = null; // { t, seconds, done }
    const path = (k, out) => {
      // from behind the Three Sisters in two long bends over the Tower and Mount Rundle
      const a = 1.2 - 2.5 * k,
        e = 0.56 + 0.12 * Math.sin(k * 7.2 + 0.6) + 0.04 * Math.sin(k * 15.5);
      return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    };
    function raise(seconds = 45) {
      self?.done(false);
      lift();
      return new Promise((done) => {
        self = { t: 0, seconds: Math.max(8, seconds), done };
      });
    }
    const wait = ctx.clock.daily('aurora'),
      rare = wait() < 0.14;
    let next = 25 + 60 * wait();

    ctx.eggs.define('aurora', async () => {
      if ((ctx.weather.mix?.gloom ?? 0) > 0.3 || (S.uRoof.value.y || 0) > 0.3) ctx.weather.set('clear', 4);
      const night = (ctx.sky.dark || 0) > 0.55 ? null : ctx.sky.borrow(ctx.clock.hours() < 9 ? 5 : 22.5, 5);
      await night?.there;
      ctx.discover('aurora');
      await raise(48);
      night?.back(7);
    });
    extend(ctx.sky.aurora, {
      get level() {
        return level;
      },
      paint(o = {}) {
        if (o.at) dir.fromArray(Array.isArray(o.at) ? o.at : [o.at.x, o.at.y, o.at.z]).normalize();
        else {
          if (!skyAt(o.u, o.v, at)) return;
          dir.copy(at).normalize();
        }
        trace(dir);
      },
      lift,
      raise,
    });
    const reset = bus.on('context:restored', () => {
      aPost.needsUpdate = aWay.needsUpdate = aLook.needsUpdate = true;
    });

    return {
      update(dt) {
        const now = u.uTime.value;
        if (self) {
          // it unrolls in a few seconds, stays, and goes as those of the hand do
          const draw = ctx.calm ? 12 : 7,
            from = self.t / draw;
          self.t += dt;
          if (from < 1) for (let k = from; k < Math.min(1, self.t / draw); k += 0.01) trace(path(k, dir));
          else if (stroke) lift();
          if (self.t > self.seconds) {
            const { done } = self;
            self = null;
            newest = Math.min(newest, now - HANGS - 6);
            for (let i = 0; i < N; i++)
              for (let j = 0; j < ROWS; j++) look[(i * ROWS + j) * 4] = Math.min(look[(i * ROWS + j) * 4], now - HANGS);
            aLook.needsUpdate = true;
            done(true);
          } else if (self.t > HANGS - 4 && from >= 1) {
            // somebody asked for a long one: it stays young
            for (let i = 0; i < N * ROWS; i++) if (look[i * 4] > 0) look[i * 4] += dt;
            newest += dt;
            aLook.needsUpdate = true;
          }
        } else if (rare && dark() && !hand.id && (next -= dt) < 0) {
          next = 240 + 300 * Math.random();
          if (!ctx.ceremony.busy) raise(70);
        }
        const age = now - newest,
          want = age < FADES + 1 ? 1 - smoothstep(HANGS, FADES, age) : 0;
        level = damp(level, want * (stroke > 1 || self ? 1 : clamp(length / 5)), 1.4, dt);
        if (level < 0.002) level = 0;
        own.uDark.value = smoothstep(0.35, 0.9, ctx.sky.dark || 0);
        own.uLively.value = ctx.calm ? 0.4 : 1;
        mesh.visible = age < FADES + 1 && own.uDark.value > 0.01;
        if (level > 0) {
          // the snow takes a little of the green
          const c = u.uSkyColor.value,
            k = level * own.uDark.value * 0.05;
          c.r += 0.1 * k;
          c.g += 0.9 * k;
          c.b += 0.45 * k;
        }
      },
      dispose() {
        reset?.();
        canvas.removeEventListener('pointerdown', down);
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerup', up);
        canvas.removeEventListener('pointercancel', up);
        mesh.removeFromParent();
        g.dispose();
        mat.dispose();
      },
    };
  },
};
