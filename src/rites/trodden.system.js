import { BufferAttribute, BufferGeometry, CanvasTexture, LinearMipmapLinearFilter, Mesh, NoColorSpace, Vector2, Vector4 } from 'three';
import { DOME, GROUND, saddleAt } from '../core/layout.js';
import { clamp, smoothstep } from '../core/random.js';
import { ROOF_R } from '../world/dome/outline.js';
import { manners } from './manners.js';
import { SIZE, sheet } from './trodden/sheet.js';
import { NAME, PATCH, toMap } from './trodden/steps.js';
import { deepAt, nextAfter, writtenAt } from './trodden/when.js';

// The name in the snow. Every morning before it gets light somebody comes up through the hatch in the roof of the Dome and treads the first name of whoever the
// globe belongs to into the fresh snow, in letters as long as those on a road, so that one can read them from the desk. Nobody has ever been seen. By night
// the snow has filled half of it, a good shake fills the rest, and in the morning it is there again. On a first visit it is written while one looks on.
//
//   ctx.systems.trodden.depth      0..1, how much of it can be read          .write()    they come now, and one sees the steps
//   event: trodden { first } or { dawn } when they begin
// One sheet of fresh snow over the middle of the saddle, one draw call. While the roof is clear there is no snow on it, and no name.
const FIRST = 70, //    seconds a first visitor has been here before it happens
  LIFT = 0.012,
  DEEP = 0.03,
  ROWS = 26,
  COLS = 40;
const F = (x) => x.toFixed(4);

const PARS = /* glsl */ `
in vec2 vN; uniform sampler2D tName; uniform vec4 uName; uniform vec2 uWord; // how far they have come, how deep it still is, how much of the snow is there; half the size of the word
const vec2 RIGHT = vec2(${F(Math.cos(NAME.a))}, ${F(-Math.sin(NAME.a))}), NEAR = vec2(${F(Math.sin(NAME.a))}, ${F(Math.cos(NAME.a))}), SHEET = vec2(${F(SIZE[0])}, ${F(SIZE[1])});
float gTrod = 0., gWall = 0., gLip = 0., gShow = 0., gFar = 0.;
float trod(vec2 uv){ vec2 m = texture(tName, uv).rg; return m.r*smoothstep(0., .012, uName.x - m.g); }`;
const SURFACE = /* glsl */ `
{
  float R = length(p.xz - vec2(${F(DOME.x)}, ${F(DOME.z)})); if (R > ${F(ROOF_R - 0.04)}) discard;
  // fresh snow has drifted to where they write, over the bare panels on either side as well
  vec2 at = vec2(mix(${F(PATCH[0])}, ${F(PATCH[2])}, vN.x), mix(${F(PATCH[3])}, ${F(PATCH[1])}, vN.y)), out2 = abs(at) - uWord;
  vec2 q = mat2(.83, .56, -.56, .83)*p.xz; q += .5*(vec2(vnoise(vec3(q*1.1, 7.7)), vnoise(vec3(q.yx*1.1, 2.3))) - .5); // turned and bent, so that no edge runs straight
  float off = length(max(out2, 0.)) + min(max(out2.x, out2.y), 0.) + (vnoise(vec3(q.x*1.25, 3.1, q.y*.9)) - .5)*.55 + (vnoise(vec3(q.y*2.9, 1.7, q.x*2.6)) - .5)*.2 + (vnoise(p*9.) - .5)*.12*lodf(.1);
  float drift = 1. - smoothstep(-.2, .3, off);
  vec2 T = 1.5/vec2(textureSize(tName, 0)); float D = ${F(DEEP)};
  float c = trod(vN), e = trod(vN + vec2(T.x, 0.)), w = trod(vN - vec2(T.x, 0.)), u = trod(vN + vec2(0., T.y)), d = trod(vN - vec2(0., T.y));
  float m = (c*2. + e + w + u + d)/6.*uName.y;
  vec2 dg = vec2(e - w, d - u)*uName.y/(2.*T*SHEET), sl = -D*(dg.x*RIGHT + dg.y*NEAR);
  sl *= min(1., 1.1/max(length(sl), 1e-4));
  n = normalize(vec3(n.x/n.y - sl.x, 1., n.z/n.y - sl.y));
  // the shade of the wall toward the light
  vec2 L = uSunDir.xz/max(length(uSunDir.xz), .05), to = vec2(dot(L, RIGHT), -dot(L, NEAR))/SHEET; float rise = uSunDir.y/max(length(uSunDir.xz), .05), sh = 0.;
  for (int i = 1; i <= 3; i++) { float k = float(i)*.013; sh = max(sh, smoothstep(0., .45, c - trod(vN + to*k) - k*rise/D)); }
  float soft = textureLod(tName, vN, 3.6).r*smoothstep(0., .012, uName.x - texture(tName, vN).g)*uName.y;
  gFar = smoothstep(.025, .085, gPx); // from the desk walls and boots are smaller than a pixel. What is left of them is a darker line
  gTrod = smoothstep(.05, mix(.85, .42, gFar), m); gWall = sh*m*(1. - gFar); gLip = clamp(soft*1.8 - m*1.6, 0., 1.)*(1. - gFar);
  gShow = max(drift, clamp(smoothstep(.015, .20, m) + gLip*.7, 0., 1.))*smoothstep(${F(ROOF_R - 0.04)}, ${F(ROOF_R - 0.2)}, R)*uName.z;
  if (gShow < .004) discard;
  s.snow = 1.; s.snowable = 0.; s.ao = 1. - .22*gTrod;
}`;
const FINAL = /* glsl */ `
outgoingLight *= mix(vec3(1.), mix(vec3(.55,.69,.89), vec3(.36,.52,.80), gFar), gTrod*.92)*(1. - .28*gWall)*(1. + .06*gLip);
diffuseColor.a = gShow;`;

/** A piece of the saddle, a hand above it, with the picture laid over it. */
function skin() {
  const pos = [],
    nor = [],
    uv = [],
    idx = [],
    [u0, v0, u1, v1] = PATCH,
    e = 0.01;
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i <= COLS; i++) {
      const [x, z] = toMap(u0 + ((u1 - u0) * i) / COLS, v0 + ((v1 - v0) * j) / ROWS),
        gx = (saddleAt(x + e, z) - saddleAt(x - e, z)) / (2 * e),
        gz = (saddleAt(x, z + e) - saddleAt(x, z - e)) / (2 * e),
        l = Math.hypot(gx, 1, gz);
      pos.push(x - (gx / l) * LIFT, GROUND + saddleAt(x, z) + LIFT / l, z - (gz / l) * LIFT);
      nor.push(-gx / l, 1 / l, -gz / l);
      uv.push(i / COLS, 1 - j / ROWS);
      if (i && j) {
        const d = j * (COLS + 1) + i,
          a = d - COLS - 2;
        idx.push(a, d - 1, d, a, d, a + 1);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aN', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  g.computeBoundingSphere();
  return g;
}
const ground = (x, z) => [x, GROUND + saddleAt(x, z) + 0.03, z];

const SAID = [
  ['narrator', 'Small boots. Good handwriting. No witnesses.'],
  ['narrator', 'The hatch was closed again very gently. All we found was one mitt.'],
  ['coyote', 'Do not look at me. I walk on four.'],
  ['horse', 'I saw nothing. It was dark, I was asleep, and I promised.'],
  ['narrator', 'We asked who it was. Everybody looked at somebody else.'],
];

export default {
  id: 'trodden',
  order: 75,
  init(ctx) {
    const { bus, clock, memory, scene, u } = ctx,
      may = manners(ctx),
      uName = { value: new Vector4(0, 0, 0, 0) },
      uWord = { value: new Vector2(2, 1) },
      tName = { value: null };
    const blank = Object.assign(document.createElement('canvas'), { width: 4, height: 4 });
    blank.getContext('2d').fillRect(0, 0, 4, 4);
    const picture = (canvas) => {
      const t = new CanvasTexture(canvas);
      t.colorSpace = NoColorSpace;
      t.minFilter = LinearMipmapLinearFilter;
      t.anisotropy = 8;
      return t;
    };
    tName.value = picture(blank);
    const mesh = new Mesh(
      skin(),
      ctx.mat.make({
        name: 'trodden',
        params: { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 },
        vertexPars: 'in vec2 aN; out vec2 vN;',
        vertexWorld: 'vN = aN;',
        fragPars: PARS,
        surface: SURFACE,
        final: FINAL,
        uniforms: { uName, uWord, tName },
        depth: false,
      }),
    );
    mesh.name = 'trodden';
    mesh.renderOrder = 6; // before the clear roof
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    scene.add(mesh);

    let state = null, // null: nobody has been there yet     'writing'     'there'
      name = '',
      plan = null,
      walked = 0, //    0..1
      seconds = 16,
      deep = 0,
      goal = 0, //      how deep it is by now
      shown = 0,
      worn = 0,
      next = Infinity, // when they come again
      wait = 0,
      since = 0,
      step = 0, //      the next boot
      puff = 0,
      said = 0,
      told = false;
    const mine = () => ctx.owner?.mine !== false,
      bare = () => (ctx.dome?.clearness ?? 0) > 0.01,
      keep = () => mine() && memory.set('trodden', { at: writtenAt(clock.now()), worn: Math.round(worn * 100) / 100 });

    /** The name of whoever it belongs to, laid out and painted. */
    async function spell() {
      const to = ctx.owner?.firstName?.trim() || '';
      if (to === name) return;
      name = to;
      plan = null;
      if (!to) return;
      await ctx.ink.loadGlyphs(to);
      if (name !== to) return;
      const s = sheet(to, ctx.quality.tier === 'low' ? 130 : 190);
      if (!s) return;
      tName.value.dispose();
      tName.value = picture(s.canvas);
      plan = s.plan;
      uWord.value.set(plan.box[2], plan.box[3]);
      seconds = clamp(plan.long / 1.5, 12, 26);
    }
    /** Somebody has been here before, or it is somebody else's globe: then it is simply there. */
    function open() {
      const book = mine() ? memory.get('trodden') : null,
        now = clock.now();
      next = nextAfter(now);
      worn = book && book.at === writtenAt(now) ? book.worn : 0;
      told = worn > 0.9;
      const first = mine() && !book && (ctx.visits?.days ?? 1) < 2 && !ctx.flags.still;
      state = first ? null : 'there';
      walked = first ? 0 : 1;
    }
    function write(why = {}) {
      if (!plan || state === 'writing') return false;
      worn = 0;
      told = false;
      step = 0;
      keep();
      state = ctx.calm || bare() || !ctx.entered ? 'there' : 'writing';
      walked = state === 'there' ? 1 : 0;
      deep = state === 'there' ? 0 : 1;
      goal = 1;
      if (state === 'writing') bus.emit('trodden', why);
      return true;
    }
    /** One boot after the other, and a little snow flies. */
    function tread(dt) {
      walked = Math.min(1, walked + dt / seconds);
      let last = null;
      while (step < plan.prints.length && plan.prints[step][4] <= walked) last = plan.prints[step++];
      if (last && (puff -= dt) < 0) {
        puff = 0.55;
        const at = ground(...toMap(last[0], last[1]));
        ctx.snow.burst({ at, power: 0.05, radius: 0.1 });
        ctx.audio.play('step.snow', { at, gain: 0.5, caption: '' });
      }
      if (walked >= 1) state = 'there';
    }

    const at = ground(...toMap(0, 0)),
      readable = () => state === 'there' && deep > 0.2 && shown > 0.5;
    const touch = ctx.touch.add({
      id: 'snow-name',
      get name() {
        return mine() ? 'Your name, on the roof' : `${name}’s name, on the roof`;
      },
      meaning: 'Somebody treads it into the fresh snow every morning before it gets light. Nobody has ever been seen.',
      at,
      get r() {
        return ctx.rig.distanceTo(at) < 7 ? 1.6 : 0.7; // whoever has come up here means the name, from further off most mean the Dome
      },
      order: 34,
      focus: () => ({ dist: ctx.camera.aspect < 0.8 ? 2 + 2.15 * (plan?.box[2] ?? 2.25) : 5.4, az: NAME.a, el: 0.72 }), // the whole word, on a narrow screen too
      // from the desk a finger on the roof means the Dome
      enabled: () => readable() && ctx.rig.distanceTo(at) < 11,
      act() {
        const r = plan.prints;
        for (let i = 1; i < 6; i++)
          ctx.snow.burst({ at: ground(...toMap(...r[Math.floor((r.length * i) / 6)])), power: 0.12, radius: 0.24 });
        ctx.audio.play('step.snow', { at, gain: 0.7 });
        const [who, text] = SAID[said++ % SAID.length];
        ctx.say(text, { who, fresh: 6 });
      },
    });

    const off = [
      bus.on('owner', spell),
      bus.on('ready', open),
      bus.on('entered', () => {
        since = 0;
        if (next === Infinity) open();
      }),
      bus.on('memory:cleared', () => {
        if (ctx.entered) worn = 0;
      }),
      bus.on('shake', ({ strength = 1 } = {}) => {
        if (state !== 'there') return;
        worn = clamp(worn + 0.3 * strength);
        keep();
      }),
    ];
    if (ctx.owner) spell();

    return {
      get depth() {
        return state && plan ? deep * shown : 0;
      },
      get state() {
        return state;
      },
      write,
      update(dt) {
        if (!plan) {
          mesh.visible = false;
          return;
        }
        since += dt;
        if ((wait -= dt) < 0) {
          wait = 0.5;
          const now = clock.now();
          if (now >= next) {
            next = nextAfter(now);
            write({ dawn: true });
          } else if (!state && since > FIRST && ctx.entered && !bare() && may.quiet()) write({ first: true });
          else if (state === 'there' && !told && worn > 0.9 && mine() && may.quiet()) {
            told = true;
            ctx.say('There goes the name. Somebody will be up there again before it gets light.', { kind: 'note', fresh: 10 });
          }
          goal = !state ? 0 : state === 'writing' ? 1 : deepAt(now, worn);
        }
        if (state === 'writing') tread(dt);
        const snow = smoothstep(0.08, 0.32, u.uSnowCover.value) * (1 - smoothstep(0, 0.14, ctx.dome?.clearness ?? 0));
        deep += (goal - deep) * (1 - Math.exp(-dt * 0.8));
        shown += (snow - shown) * (1 - Math.exp(-dt * (snow < shown ? 9 : 1.2)));
        uName.value.set(walked * 1.02, deep, shown, 0);
        mesh.visible = shown > 0.01; // the fresh snow lies there before they come, and after it has filled the letters
      },
      dispose() {
        off.forEach((f) => f());
        may.dispose();
        ctx.touch.remove(touch);
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
        tName.value.dispose();
      },
    };
  },
};
