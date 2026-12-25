import { Points, Mesh, BufferGeometry, BufferAttribute, ShaderMaterial, AdditiveBlending, Color, Vector3, DoubleSide } from 'three';
import { DOME_R, HORIZON_Y, GLSL_DOME, starVector, starDir, domeOf, planets } from '../../core/astro.js';
import { GLSL_NOISE } from '../../core/glsl.js';
import { rng, clamp, DEG, TAU } from '../../core/random.js';
import { col } from '../../core/palette.js';
import { GLSL_CLOUDS } from './clouds.glsl.js';
import { STARS, FIGURES, ALIAS } from './starlist.js';

// The night over the prairie: some two hundred real stars at their real places, four planets, three thousand faint ones and the figures between them.
// One draw call for the stars, one more while a figure is traced in gold.
const FAINT = 3200,
  R = DOME_R - 0.06,
  BELT = starVector(5.6036, -1.202),
  SISTERS = 'seven-sisters',
  SIX = FIGURES[SISTERS].stars,
  HERO = new Set(FIGURES.orion.stars),
  STAY = 9, //                             seconds a figure stays drawn for whoever pointed at it
  NOTES = [1, 1.122, 1.26, 1.498, 1.682, 2]; // of the music box

/** Colour of a star from its B-V index: blue-white to ember, slightly richer than life. */
function starColor(bv, out) {
  const t = clamp((bv + 0.3) / 2.1),
    blue = [0.62, 0.77, 1.0],
    white = [1.0, 0.97, 0.92],
    ember = [1.0, 0.56, 0.26];
  const a = t < 0.34 ? blue : white,
    b = t < 0.34 ? white : ember,
    k = t < 0.34 ? t / 0.34 : ((t - 0.34) / 0.66) ** 0.85;
  return out.setRGB(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
}
/** Orion is the figure of these nights: the sky swells a little around the belt, like a lens. Lines through the belt stay straight. */
function swell(v) {
  const a = v.angleTo(BELT),
    k = 1 + 0.42 * Math.exp(-((a / (25 * DEG)) ** 2));
  if (a > 1e-6 && a < 2) {
    const axis = new Vector3().crossVectors(BELT, v).normalize();
    v.applyAxisAngle(axis, a * (k - 1));
  }
  return v;
}

export function makeStars(ctx, S) {
  const { scene, u } = ctx;
  const at = new Map(),
    heart = new Vector3();
  for (const s of STARS) at.set(s.name, starVector(s.ra, s.dec));
  // the Seven Sisters fit under a fingernail held at arm's length; spread them so that they can be told apart
  for (const n of SIX) heart.add(at.get(n));
  heart.normalize();
  for (const n of SIX) {
    const v = at.get(n);
    v.sub(heart).multiplyScalar(4.4).add(heart).normalize();
  }
  for (const v of at.values()) swell(v);
  swell(heart);

  // ---- points ---------------------------------------------------------------------------------
  const PL = planets(ctx.clock.sceneDate()),
    n = STARS.length + PL.length + FAINT,
    r = rng('stars');
  const pos = new Float32Array(n * 3),
    look = new Float32Array(n * 4),
    tint = new Float32Array(n * 3),
    c = new Color(),
    v = new Vector3(),
    w = new Vector3(),
    mid = new Vector3(),
    star = new Vector3(),
    index = new Map();
  let k = 0;
  const put = (p, m, bv, phase, hex) => {
    const mag = Math.max(m, -2.2);
    p.toArray(pos, k * 3);
    // size in pixels on a 900-pixel picture, brightness, phase of the twinkle, magnitude
    look.set(
      [
        mag < 5 ? 2.4 + 6.0 * Math.exp(-(mag + 1.5) * 0.4) : 2.1 - (mag - 5) * 0.16,
        mag < 5 ? 0.12 + 4.2 * Math.exp(-(mag + 1.5) * 0.4) : 0.42 * Math.exp(-(mag - 5) * 0.52),
        phase,
        mag,
      ],
      k * 4,
    );
    if (hex != null) c.set(hex);
    else starColor(bv, c);
    c.toArray(tint, k * 3);
    return k++;
  };
  // Orion is drawn a magnitude brighter and in fuller colour than life, or nobody would find it among the flakes on a phone
  for (const s of STARS) {
    index.set(
      s.name,
      put(
        at.get(s.name),
        SIX.includes(s.name) ? s.mag - 1.25 : HERO.has(s.name) ? Math.min(s.mag, 2.2) - 1.15 : s.mag,
        HERO.has(s.name) ? s.bv * 1.12 - 0.04 : s.bv,
        r(),
      ),
    );
  }
  const firstPlanet = k;
  for (const p of PL) put(starVector(p.ra, p.dec), p.mag, 0, r(), p.color);
  const POLE = new Vector3(-0.8677, 0.456, -0.1981); // of the galaxy
  for (let i = 0; i < FAINT;) {
    // denser along the Milky Way
    const y = r.range(-1, 1),
      a = r() * TAU,
      q = Math.sqrt(1 - y * y);
    v.set(q * Math.cos(a), y, q * Math.sin(a));
    const b = v.dot(POLE);
    if (r() > 0.34 + 0.66 * Math.exp((-b * b) / 0.05)) continue;
    put(v, 5 + 2.4 * Math.sqrt(r()), r.range(-0.2, 1.3), r());
    i++;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aLook', new BufferAttribute(look, 4));
  g.setAttribute('aTint', new BufferAttribute(tint, 3));
  const shared = {
    uStarMat: S.uStarMat,
    uTime: u.uTime,
    uDark: { value: 0 },
    uPx: { value: 1 },
    uCalm: { value: 1 },
    uCrisp: { value: 1 },
  };
  const FIRST = Math.min(...SIX.map((name) => index.get(name))),
    SEAT = SIX.map((name) => index.get(name) - FIRST),
    rings = new Float32Array(6); // the notes go along the figure, the list by brightness
  const mat = new ShaderMaterial({
    name: 'stars',
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      ...shared,
      uCloud: S.uCloud,
      uCloudRun: S.uCloudRun,
      uLens: S.uLens,
      uRoof: S.uRoof,
      uRing: { value: new Float32Array(6) },
      uFirst: { value: FIRST },
      uVeil: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aLook; attribute vec3 aTint; uniform mat3 uStarMat; uniform float uTime, uDark, uPx, uCalm, uCrisp, uRing[6]; uniform float uFirst, uVeil; varying vec4 vC; varying vec3 vBig;
      ${GLSL_DOME}
      ${GLSL_NOISE}
      ${GLSL_CLOUDS}
      void main(){
        vec3 d = uStarMat * position, n = domeOf(d), P = n*${R.toFixed(3)};
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
        // the dome is painted on the inside only; low stars drown in the haze; bright ones come out first at dusk
        float seen = smoothstep(.03, .22, dot(-n, normalize(cameraPosition - P))) * smoothstep(.015, .20, d.y);
        float first = clamp((aLook.w + 1.6)/9., 0., 1.); seen *= smoothstep(first*.75, first*.75 + .28, uDark);
        if (seen > .004) seen *= 1. - min(1.06*cloudCover(P), 1.); // clouds pass before them
        // two slow incommensurate breaths: deeper near the horizon, never quicker than one a second
        float s = aLook.z*6.2831, tw = sin(uTime*(1.3 + 2.6*aLook.z) + s*7.)*.6 + sin(uTime*(.83 + 1.9*fract(aLook.z*7.3)) + s*3.)*.4;
        float b = aLook.y * uCrisp * (1. + tw * mix(.34, .16, smoothstep(.1,.6,d.y)) * uCalm);
        float big = 1., veil = 0.; int k = gl_VertexID - int(uFirst + .5); if (k >= 0 && k < 6) { veil = uVeil; b *= 1. + 3.*uRing[k] + .9*veil; big += 1.8*uRing[k] + .5*veil; }
        vBig = vec3(max(smoothstep(1.7, .3, aLook.w), .8*veil), 1. + 4.6*veil, veil);
        float px = aLook.x * uPx * big * (1. + vBig.x*.7) * clamp(7.5/distance(P, cameraPosition), 1., 2.4), least = 1.7; // on a small picture a star gets fainter, not finer than a pixel
        vC = vec4(aTint * b * min(1., px/least), seen); gl_PointSize = max(least, px) * vBig.y;
        if (seen < .004) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vC; varying vec3 vBig;
      void main(){
        vec2 h = gl_PointCoord*2.-1., p = h*vBig.y; float q = dot(p,p), s = 1. + vBig.x*2.4;
        float a = exp(-q*4.2*s*s) + .16*exp(-q*2.6);
        a += vBig.x * .20 * (exp(-abs(p.x)*22.)*exp(-abs(p.y)*4.2) + exp(-abs(p.y)*22.)*exp(-abs(p.x)*4.2)); // the brightest keep a fine cross
        a *= smoothstep(1., .72, sqrt(q));
        // while the gathered stars ring, the dust between them shows blue, combed one way, as in the long exposures
        float r2 = dot(h,h), dust = vBig.z * exp(-r2*3.4) * smoothstep(1., .55, r2) * (1. + .17*sin(dot(h, vec2(5., 9.)) + vC.r*40.) + .10*sin(dot(h, vec2(13., 17.)) + vC.g*70.));
        gl_FragColor = vec4((vC.rgb*a + vec3(.16,.34,1.)*.115*dust) * vC.a, 1.);
      }`,
  });
  const points = new Points(g, mat);
  points.name = 'stars';
  points.frustumCulled = false;
  points.renderOrder = -30;
  points.matrixAutoUpdate = false;
  scene.add(points);
  let near = 1;
  // a photograph may be larger than the screen, and so are its stars
  points.onBeforeRender = (r) => {
    const to = r.getRenderTarget();
    shared.uPx.value = ((to ? to.height : ctx.engine.H) / 900) * near;
  };

  // ---- figures --------------------------------------------------------------------------------
  const names = Object.keys(FIGURES),
    amount = new Float32Array(names.length),
    target = new Float32Array(names.length),
    held = new Float32Array(names.length),
    ORION = names.indexOf('orion'),
    SIBS = names.indexOf(SISTERS),
    pencil = { value: 0 };
  let wait = 0,
    ringing = -1;
  const lines = figureLines(names, at, shared, amount, ORION, pencil);
  lines.visible = false;
  scene.add(lines);
  const figure = (name) => {
    const q = String(name).toLowerCase(),
      f = ALIAS[q] || q;
    return FIGURES[f] ? f : null;
  };

  let planetsAt = 0;
  // whoever points at a figure sees its lines drawn in gold and hears a few notes. The Seven Sisters answer one after the other
  const touches = names
    .map((id, f) => {
      const F = FIGURES[id];
      if (!F.touch) return null;
      const t = ctx.touch.add({
        id,
        name: F.name,
        meaning: F.says,
        at: [0, 6, -7],
        r: F.touch,
        order: 91,
        focus: { dist: 9, az: 0, el: -0.3 },
        enabled: () => t.up,
        act() {
          held[f] = STAY;
          target[f] = 1;
          if (f === SIBS) ringing = 0;
          const n = f === SIBS ? 6 : 3;
          for (let i = 0; i < n; i++)
            ctx.audio.play('musicbox.note', { at: t.at, gain: 0.5, rate: NOTES[f === SIBS ? i : (i * 2 + f) % 6], delay: 0.34 * i });
        },
      });
      t.up = false;
      t.f = f;
      t.size = F.touch;
      t.dirs = F.stars.map((s) => at.get(s));
      return t;
    })
    .filter(Boolean);
  const world = (dir) => domeOf(dir.applyMatrix3(S.uStarMat.value), new Vector3()).multiplyScalar(R);
  const api = {
    points,
    lines,
    rings,
    /** World points [x, y, z] of a figure's stars in order (or of one star by name), where they are painted now. Empty if unknown. */
    find(name) {
      const f = figure(name),
        list = f ? FIGURES[f].stars : at.has(String(name).toLowerCase()) ? [String(name).toLowerCase()] : [];
      return list.map((s) => world(at.get(s).clone()).toArray());
    },
    /** What a figure is called, and one sentence about it: { name, says }, or null. */
    about(name) {
      return FIGURES[figure(name)] || null;
    },
    /** Trace a figure in thin gold lines: amount 0 (gone) .. 1 (complete). It is drawn at the pace of a hand. */
    light(name, a = 1) {
      const f = figure(name);
      if (f) target[names.indexOf(f)] = clamp(a);
    },
    /** Is the whole figure up and the sky dark enough to see it? */
    visible(name) {
      const p = api.find(name);
      return p.length > 0 && shared.uDark.value > 0.35 && p.every((q) => q[1] > HORIZON_Y + 1.1);
    },
    /** True altitude of a star in radians for a given state of the sky. */
    altitude(name, st) {
      const s = STARS.find((x) => x.name === name);
      return s ? Math.asin(starDir(s.ra, s.dec, st.sidereal, v).y) : -1;
    },
    /** gloom: snow clouds, which hide all of them; crisp: frost, in which they burn */
    set(st, dark, gloom, date, crisp = 0) {
      shared.uDark.value = Math.min(1, dark * 1.02) * clamp(1 - 1.56 * gloom);
      shared.uCrisp.value = 1 + 0.45 * crisp;
      points.visible = shared.uDark.value > 0.004;
      const m = v.copy(S.uMoonAt.value).multiplyScalar(R),
        night = shared.uDark.value > 0.35;
      for (const t of touches) {
        // in the middle of its stars, and only while all of them are up
        let up = night;
        mid.set(0, 0, 0);
        for (const d of t.dirs) {
          w.copy(d).applyMatrix3(S.uStarMat.value);
          domeOf(w, star).multiplyScalar(R);
          mid.add(star);
          if (star.y < HORIZON_Y + 1.1) up = false;
        }
        mid.setLength(R).toArray(t.at);
        t.r = clamp(m.distanceTo(mid) - 0.75, 0, t.size); // with the moon in its arms the moon goes first
        t.up = up && t.r > 0;
        t.focus.az = Math.atan2(-mid.x, -mid.z);
        t.focus.el = -Math.asin(clamp(mid.y / R, -1, 0.75));
      }
      if (Math.abs(date.getTime() - planetsAt) > 3.6e6) {
        planetsAt = date.getTime();
        planets(date).forEach((p, i) => swell(starVector(p.ra, p.dec, v)).toArray(pos, (firstPlanet + i) * 3));
        g.attributes.position.needsUpdate = true;
      }
    },
    update(dt) {
      const { camera, engine } = ctx,
        d = camera.position.length();
      near = 1 + 0.55 * clamp((40 - d) / 30);
      shared.uPx.value = (engine.H / 900) * near;
      shared.uCalm.value = ctx.calm ? 0.35 : 1;
      // on a dark night somebody has pencilled Orion into the sky; it takes them a little while, and it stays until morning
      const up = shared.uDark.value > 0.6 && touches[0].up;
      wait = up ? wait + dt : 0;
      pencil.value = clamp(pencil.value + (up ? (wait > 2.5 ? dt / 7 : 0) : -dt / 3));
      if (ringing >= 0) {
        // one swells after the other, in time with the notes
        ringing += dt;
        for (let i = 0; i < 6; i++) {
          const q = (ringing - 0.34 * i) / 0.9;
          rings[i] = q > 0 && q < 1 ? Math.sin(q * Math.PI) ** 2 : 0;
        }
        if (ringing > 4) ringing = -1;
      }
      let any = pencil.value > 0.002;
      for (let i = 0; i < amount.length; i++) {
        if (held[i] > 0 && (held[i] -= dt) <= 0) target[i] = 0;
        const step = dt / 2.4;
        amount[i] += clamp(target[i] - amount[i], -step * 1.4, step);
        if (amount[i] > 0.002) any = true;
      }
      for (let i = 0; i < 6; i++) mat.uniforms.uRing.value[SEAT[i]] = rings[i];
      const veil = amount[SIBS];
      mat.uniforms.uVeil.value = veil * veil * (3 - 2 * veil);
      lines.visible = any && points.visible;
    },
    dispose() {
      for (const t of touches) ctx.touch.remove(t);
      g.dispose();
      mat.dispose();
      lines.geometry.dispose();
      lines.material.dispose();
    },
  };
  return api;
}

/** Every stroke of every figure as a hair-thin ribbon that follows the curve of the sky. */
function figureLines(names, at, shared, amount, ORION, pencil) {
  const A = [],
    B = [],
    T = [],
    I = [],
    SEG = 7;
  names.forEach((name, f) => {
    const strokes = FIGURES[name].lines.split('|').flatMap((l) => {
      const q = l.split(' ');
      return q.slice(1).map((s, i) => [at.get(q[i]), at.get(s)]);
    });
    const len = strokes.map(([a, b]) => a.angleTo(b)),
      total = len.reduce((x, y) => x + y, 0);
    let run = 0;
    strokes.forEach(([a, b], i) => {
      const gap = Math.min(0.3, ((name === SISTERS ? 0.24 : 1.0) * DEG) / len[i]),
        base = A.length / 3;
      for (let j = 0; j <= SEG; j++)
        for (const side of [-1, 1]) {
          const t = gap + (1 - 2 * gap) * (j / SEG);
          A.push(a.x, a.y, a.z);
          B.push(b.x, b.y, b.z);
          T.push(t, side, f, (run + len[i] * t) / total);
        }
      for (let j = 0; j < SEG; j++) {
        const q = base + j * 2;
        I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
      run += len[i];
    });
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(A), 3));
  g.setAttribute('aTo', new BufferAttribute(new Float32Array(B), 3));
  g.setAttribute('aRun', new BufferAttribute(new Float32Array(T), 4));
  g.setIndex(I);
  const mat = new ShaderMaterial({
    name: 'star-figures',
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    uniforms: {
      ...shared,
      uAmount: { value: amount },
      uPencil: pencil,
      uGold: { value: col('goldLeaf').clone().multiplyScalar(1.15) },
      uRes: { value: new Vector3() },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTo; attribute vec4 aRun; uniform mat3 uStarMat; uniform float uAmount[${names.length}], uPx, uPencil; varying vec4 vL; varying float vPen;
      ${GLSL_DOME}
      vec4 place(float t, out vec3 n){ vec3 d = uStarMat*normalize(mix(position, aTo, t)); n = domeOf(d); return projectionMatrix*viewMatrix*vec4(n*${R.toFixed(3)}, 1.); }
      void main(){
        vec3 n, m; vec4 a = place(aRun.x, n), b = place(aRun.x + .02, m);
        float asp = projectionMatrix[1][1]/projectionMatrix[0][0];
        vec2 dir = normalize((b.xy/b.w - a.xy/a.w)*vec2(asp, 1.) + 1e-7), off = vec2(-dir.y, dir.x)/vec2(asp, 1.);
        a.xy += off * aRun.y * (1.15*uPx) * (2./(900.*uPx)) * a.w * 1.5;
        vL = vec4(aRun.y, aRun.w, uAmount[int(aRun.z + .5)], smoothstep(.03, .22, dot(-n, normalize(cameraPosition - n*${R.toFixed(3)}))));
        vPen = abs(aRun.z - ${ORION}.) < .5 ? uPencil : 0.; gl_Position = a;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uGold; uniform float uDark; varying vec4 vL; varying float vPen;
      void main(){
        float on = smoothstep(vL.z*1.03 + .004, vL.z*1.03 - .012, vL.y) * step(.001, vL.z), tip = exp(-abs(vL.y - vL.z*1.03)*34.) * smoothstep(1., .94, vL.z);
        float a = exp(-vL.x*vL.x*5.) * vL.w * uDark, pen = smoothstep(vPen*1.03 + .004, vPen*1.03 - .012, vL.y) * step(.001, vPen);
        gl_FragColor = vec4(uGold * a * max(on * (.62 + 2.2*tip) * smoothstep(0., .12, vL.z), pen*.17), 1.);
      }`,
  });
  const m = new Mesh(g, mat);
  m.name = 'star-figures';
  m.frustumCulled = false;
  m.renderOrder = -29;
  m.matrixAutoUpdate = false;
  return m;
}
