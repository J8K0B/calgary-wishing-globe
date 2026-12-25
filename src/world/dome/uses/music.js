// A home for music: a big night in the middle of a tour. A stage at the far end under a truss that has the line of the roof, a band in full swing, a wall of light behind
// it, and a floor full of people who know all the words.
//
//   lib/band.js    what they play, and how            lib/beams.js   light one can see
//   lib/stage.js   trusses, speakers, desks, fences   lib/screen.js  the wall; lib/throng.js  the people
//
// A song has parts (PLAN), and everything follows it: how hard they play, where the lamps look, what the crowd does with its arms. One beat drives all of it.
import { HAND, SHOW, fitText } from '../../../core/ink.js';
import { col, css } from '../../../core/palette.js';
import { rng, TAU } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { FLOOR, INSIDE } from '../shape.js';
import { mix, spot } from './kitchen/craft.js';
import { faced, soul } from './kitchen/people.js';
import { amp, belt, bow, croon, drum, drums, fiddle, guitar, mic, stand, sticks, strum } from './lib/band.js';
import { Beams } from './lib/beams.js';
import { arm, leg, reach } from './lib/moves.js';
import { curved, screen } from './lib/screen.js';
import { Spray } from './lib/spray.js';
import { bent, crisp, deck, desk, fence, flightcase, flown, mover, truss, woofer } from './lib/stage.js';
import { Throng } from './lib/throng.js';

const { sin, cos, PI, min, max, hypot, abs, floor, atan2 } = Math,
  Y = FLOOR.y,
  UP = 0.115, //         the stage
  RISER = UP + 0.05, //  the drums
  FRONT = -0.7, //       where it ends, and the tongue begins
  TIP = [0, 0.02], //    the round end of the tongue
  WIDE = 0.96;

/** The truss over the stage hangs like the roof above it. x -> height over the floor */
const SADDLE = (x) => 0.98 + 0.27 * (x / 1.1) ** 2;
const HEADS = [-0.94, -0.7, -0.46, -0.2, 0.2, 0.46, 0.7, 0.94].map((x) => [x, Y + SADDLE(x) - 0.075, -0.8]);

const SONGS = [
  { title: ['PLUG IN', 'YOUR TRUCK'], scene: 0, bpm: 116, a: 'signal', b: 'amber' },
  { title: ['MITTENS', 'ON A STRING'], scene: 1, bpm: 100, a: 'neonBlue', b: 'turquoise' },
  { title: ['EIGHTH', 'AVENUE'], scene: 2, bpm: 122, a: 'neonRed', b: 'goldLeaf' },
  { title: ['THE ONE', 'ABOUT', 'THE TRUCK'], scene: 3, bpm: 112, a: 'ember', b: 'canvas' },
];
/** [name, beats, how hard, arms, sway] */
const PLAN = [
  ['intro', 8, 0.4, 0.3, 0],
  ['verse', 32, 0.55, 0.32, 0.1],
  ['chorus', 32, 1, 0.95, 0],
  ['verse', 16, 0.55, 0.4, 0.1],
  ['chorus', 24, 1, 0.95, 0],
  ['hush', 32, 0.12, 0.95, 1],
  ['last', 40, 1, 1, 0],
  ['thanks', 16, 0.3, 1, 0.2],
];

// ---- the wall of light -----------------------------------------------------------------------------
const SHOW_PARS = /* glsl */ `
  uniform vec4 uBeat; uniform vec4 uShow; uniform vec3 uHotA, uHotB;
  float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
  float ridge(float x, float s){ return .5*sin(x*1.7 + s) + .3*sin(x*4.1 + s*2.3) + .2*sin(x*9.7 + s*4.1); }
  float kick(){ return pow(abs(cos(uBeat.x*3.14159)), 6.)*uBeat.y; }
  /** The sun goes down behind the mountains, and the wheat runs towards you. */
  vec3 prairie(vec2 p){
    float t = uBeat.x; vec3 c = mix(uHotB*1.1, uHotA*.16, smoothstep(.18, .95, p.y));
    float r = .30 + .02*kick(), d = length(p - vec2(0., .47)), bars = p.y > .47 ? 1. : smoothstep(.0, .12, fract(p.y*13. + t*.125) - (.47 - p.y)*1.5);
    c = mix(c, mix(vec3(1.,.30,.10), vec3(1.,.85,.42), smoothstep(.2,.75,p.y)), smoothstep(r, r - .012, d)*bars);
    c = mix(c, uHotA*.22, step(p.y, .33 + .075*ridge(p.x*2.2, 1.))); c = mix(c, uHotA*.09, step(p.y, .27 + .05*ridge(p.x*3.4, 4.)));
    if (p.y < .23) { float q = .245 - p.y, row = abs(fract(p.x/q*.16 + .5) - .5), cross = fract(.05/q*3. + t*.25); c = mix(uHotA*.05, uHotB, smoothstep(.20, .44, row)*(.25 + .75*smoothstep(.25, 0., p.y))*(.55 + .45*step(.5, cross))); }
    return c;
  }
  /** Horseshoes, one after another, for luck. */
  vec3 shoes(vec2 p){
    vec3 c = uHotA*.05; vec2 q = vec2(p.x, p.y - .5);
    for (int i = 0; i < 6; i++) {
      float z = fract((float(i) + uBeat.x*.25)/6.), s = .035*exp(z*4.), w = .17 + .05*kick(); vec2 k = q/s;
      float d = k.y < 0. ? abs(length(k) - 1.) : abs(abs(k.x) - (1. - .16*k.y*k.y)); d += max(0., k.y - 1.05)*4.;
      float nail = length(vec2(fract(atan(k.x, -k.y)*2.2 + .5) - .5, (length(k) - 1.)*2.2));
      vec3 tone = mix(uHotA, uHotB, fract(float(i)*.5 + floor((float(i) + uBeat.x*.25)/6.)*.5)*1.6);
      c = mix(c, tone*(.35 + .9*z), smoothstep(w, w - .05, d)*(1. - .8*smoothstep(.16, .10, nail)*step(k.y, .2))*smoothstep(1., .8, z));
    }
    return c;
  }
  /** The town, and every window hears the music. */
  vec3 town(vec2 p){
    vec3 c = mix(uHotA*.45, uHotA*.03, smoothstep(.1, 1., p.y));
    for (int k = 0; k < 2; k++) {
      float w = k == 0 ? .070 : .105, x = p.x + float(k)*.037 + 4., i = floor(x/w), f = fract(x/w), r = h21(vec2(i, float(k))), hi = (k == 0 ? .34 : .16) + .34*r + .10*uBeat.y*abs(sin(uBeat.x*1.5708 + r*20.))*(.4 + r);
      if (p.y < hi && f > .06) { vec2 g = vec2(floor(f*5.), floor(p.y*38.)); float lit = step(.45, h21(g + i*7. + floor(uBeat.x*.25 + r*4.)*.37)); vec2 e = vec2(fract(f*5.), fract(p.y*38.)); c = mix(uHotA*.035, uHotB*(.3 + .7*h21(g + i)), lit*step(.25, e.x)*step(.3, e.y)*(k == 0 ? .45 : 1.)); }
    }
    float x = abs(p.x - .52), pod = .052*smoothstep(.70, .725, p.y)*smoothstep(.80, .775, p.y); if (x < .010 + pod && p.y < .86 || x < .003 && p.y < .96) c = p.y > .735 && p.y < .76 ? vec3(1.,.25,.12)*(1.2 + kick()) : uHotB*.8;
    return c;
  }
  /** The one about the truck. */
  vec3 truck(vec2 p){
    float t = uBeat.x*.5, y0 = .20; vec3 c = mix(uHotB*.8, uHotA*.14, smoothstep(.2, 1., p.y)); c += uHotB*exp(-pow(length((p - vec2(.75, .34))*vec2(1., 1.6))*3.2, 2.))*.8;
    c = mix(c, uHotA*.20, step(p.y, .36 + .06*ridge(p.x*2.2 + t*.05, 2.))); c = mix(c, uHotA*.10, step(p.y, .28 + .02*ridge(p.x*2. + t*.3, 7.)));
    float pole = fract((p.x + t*.55)/.9)*.9; if (pole < .012 && p.y < .66 || pole < .07 && abs(p.y - .60) < .008) c = uHotA*.03;
    float barn = fract((p.x + t*.30 + .3)/3.1)*3.1; if (barn < .20 && p.y < .52 && p.y > y0 || barn < .30 && p.y < .36 && p.y > y0 || (barn < .20 && p.y < .52 + .5*min(barn, .20 - barn))) c = uHotA*.55;
    if (p.y < y0) { c = uHotA*.04; if (abs(p.y - .10) < .012 && fract(p.x*2. + t*1.4) > .45) c = uHotB; }
    vec2 q = p - vec2(-.28, y0 - .035 + .010*abs(sin(uBeat.x*6.2832))*uBeat.y); vec3 red = vec3(.95,.10,.06);
    if (box(q, vec2(0., .06), vec2(.62, .165)) > 0.) c = red*(q.y < .10 ? .75 : 1.); if (box(q, vec2(.27, .16), vec2(.44, .27)) > 0.) c = red; if (box(q, vec2(.295, .175), vec2(.36, .25)) + box(q, vec2(.37, .175), vec2(.425, .25)) > 0.) c = vec3(.55,.80,.95);
    if (box(q, vec2(.03, .165), vec2(.24, .20 + .02*sin(q.x*60.))) > 0.) c = vec3(.95,.75,.30); if (box(q, vec2(.60, .115), vec2(.625, .145)) > 0.) c = vec3(1.4,1.2,.8);
    for (float w = 0.; w < 2.; w++) { float d = length(q - vec2(.13 + .36*w, .055)); if (d < .062) c = d < .026 ? vec3(.8) : vec3(.02); }
    if (q.x > .62 && q.y > -.02) c += vec3(1.,.8,.45)*.5*smoothstep(.0, .05, .055 + (q.x - .62)*.18 - abs(q.y - .125 + (q.x - .62)*.10))*exp(-(q.x - .62)*2.4);
    return c;
  }
  vec3 scene(float i, vec2 p){ return i < .5 ? prairie(p) : i < 1.5 ? shoes(p) : i < 2.5 ? town(p) : truck(p); }
  vec3 snowfall(vec2 p){ vec3 c = mix(vec3(.02,.05,.13), vec3(.005,.01,.03), p.y);
    for (float k = 1.; k < 4.; k++) { vec2 q = p*(5. + k*3.) + vec2(sin(uTime*.2 + k)*.6, uTime*(.35 + .12*k)); vec2 i = floor(q), f = fract(q) - .5; float r = h21(i + k*17.); c += vec3(.75,.85,1.)*smoothstep(.11, .04, length(f - (vec2(r, fract(r*7.)) - .5)*.7))*step(.45, r)*(1.1 - .25*k); }
    return c; }`;
const SHOW_MAIN = /* glsl */ `
  if (part > .75) return mix(uHotA, uHotB, .5 + .5*sin(uv.x*9. + uBeat.x*.7854))*(.35 + .5*kick())*(1. - .8*uShow.w); // the edge of the stage
  vec2 p = vec2((uv.x - .5)*2.15, uv.y); if (part > .25) { float r = floor(uv.y*16.), on = step(r/16., .25 + .7*uBeat.y*abs(sin(uBeat.x*1.5708 + part*40. + uv.x))); return mix(uHotA, uHotB, r/16.)*mix(.10, 1., on)*(1. - .8*uShow.w); }
  float cut = fract(uv.x*8. + uv.y*.5), k = step(cut, uShow.z*1.02 - .01);
  vec3 c = mix(scene(uShow.x, p), scene(uShow.y, p), k);
  return mix(c, snowfall(p), uShow.w)*(.62 + .20*kick());`;

// ---- people ----------------------------------------------------------------------------------------
const SINGER = 0,
  LEAD = 1,
  BASS = 2,
  RHYTHM = 3,
  FIDDLE = 4,
  DRUMS = 5,
  CHOIR = 6, //  and 7
  FANS = 8; //   and so on
const BAND = [
  { seed: 211, as: 'band', skin: 0x9a6645, hair: 0x241811, locks: 'curls', beard: '', hat: 'cowboy', hatColor: 'felt', band: 'signal', top: 'coat', topColor: 'paper', trim: 'signal', legs: 'trousers', legColor: 'paper', feet: 'western', footColor: 'signal', glasses: false, size: 1.06, carry: mic() }, // prettier-ignore
  {
    seed: 212,
    as: 'band',
    hat: '',
    locks: 'long',
    beard: '',
    top: 'vest',
    topColor: 'ink',
    legColor: 'denim',
    carry: guitar({ kind: 'electric', color: 'signal', dark: 'board' }),
  },
  { seed: 213, as: 'band', hat: 'cowboy', hatColor: 'ink', beard: 'full', top: 'shirt', topColor: 'amber', legColor: 'ink', carry: guitar({ kind: 'bass', color: 'turquoise', dark: 'walnut' }) }, // prettier-ignore
  { seed: 214, as: 'band', hat: 'cap', hatColor: 'signal', beard: 'moustache', locks: 'short', top: 'shirt', topColor: 'denim', legColor: 'ink', carry: guitar({ color: 'board', dark: 'walnut' }) }, // prettier-ignore
  {
    seed: 215,
    as: 'band',
    hat: '',
    locks: 'braids',
    beard: '',
    top: 'shirt',
    topColor: 'crimson',
    legs: 'trousers',
    legColor: 'ink',
    carry: fiddle(),
  },
  { seed: 216, as: 'band', hat: '', locks: 'short', beard: 'full', top: 'vest', topColor: 'barn', legColor: 'ink', carry: sticks() },
  { seed: 217, as: 'band', hat: '', locks: 'bun', beard: '', top: 'coat', topColor: 'gold', legColor: 'gold' },
  { seed: 218, as: 'band', hat: '', locks: 'curls', beard: '', top: 'coat', topColor: 'gold', legColor: 'gold' },
];
/** Those in the first row, who can be looked at: [x, z, what they do]. They look at the tongue or at the stage. */
const ROW = [
  [-0.3, -0.5, 'arms'], [-0.47, -0.49, 'phone'], [-0.64, -0.49, 'clap'], [-0.82, -0.47, 'arms'], [0.31, -0.5, 'clap'], [0.49, -0.49, 'arms'], [0.67, -0.49, 'hat'], [0.84, -0.46, 'arms'], // prettier-ignore
  [-0.2, -0.24, 'arms'], [0.2, -0.2, 'phone'], [-0.27, 0.13, 'hat'], [0.29, 0.06, 'arms'], [0.12, 0.3, 'arms'], [-0.13, 0.31, 'sign'],
]; // prettier-ignore
const SIGN = ROW.length - 1,
  HIGH = [0.5, 0.34]; // two friends, one on the shoulders of the other
const raised = (b, t, o) => {
  // t: beats. Up and down on every one, arms pumping
  const { seed = 0, arms = 1, k = 1 } = o,
    a = (t + seed * 0.2) * PI,
    u = abs(sin(a));
  b.root.y = 0.026 * u * k;
  leg(b, 'L', 0.1, 0.24 * (1 - u) * k, 0.05);
  leg(b, 'R', 0.1, 0.24 * (1 - u) * k, 0.05);
  arm(b, 'L', 0.25 + (2.2 + 0.2 * u) * arms, 0.25, 0.3 + 0.4 * (1 - u));
  arm(b, 'R', 0.25 + (2.2 + 0.2 * u) * arms, 0.25, 0.3 + 0.4 * (1 - u));
  b.chest.rz = 0.05 * sin(a * 0.5 + seed * 9);
  b.head.rx = -0.22;
};
const FANMOVES = {
  arms: raised,
  /** Films the whole song and will never look at it. */
  phone(b, t, o) {
    raised(b, t, { ...o, k: (o.k ?? 1) * 0.35, arms: 0.05 });
    reach(b, 'R', -0.02, 0.45, 0.13, { out: 1, down: 0.8, back: 0 });
    reach(b, 'L', 0.02, 0.45, 0.13, { out: 1, down: 0.8, back: 0 });
  },
  clap(b, t, o) {
    raised(b, t, { ...o, k: (o.k ?? 1) * 0.6, arms: 0 });
    const u = 0.028 * abs(sin(t * PI));
    reach(b, 'R', -0.012 - u, 0.43, 0.1, { out: 1, down: 0.5, back: 0 });
    reach(b, 'L', 0.012 + u, 0.43, 0.1, { out: 1, down: 0.5, back: 0 });
  },
  /** Waves a hat. */
  hat(b, t, o) {
    raised(b, t, o);
    arm(b, 'L', 0.3, 0.4, 0.9);
    arm(b, 'R', 2.5, 0.2, 0.3);
    b.foreR.rz = 0.5 * sin(t * PI);
  },
  sign(b, t, o) {
    raised(b, t, { ...o, k: (o.k ?? 1) * 0.4, arms: 0.05 });
    b.tool.y = 0.012 * abs(sin(t * PI));
    b.tool.rz = 0.09 * sin(t * PI * 0.5);
    const y = 0.41 + b.tool.y;
    reach(b, 'R', -0.075 + y * b.tool.rz * 0.4, y, 0.07, { out: 1, down: 0.4, back: 0 });
    reach(b, 'L', 0.075 + y * b.tool.rz * 0.4, y, 0.07, { out: 1, down: 0.4, back: 0 });
  },
  shoulders(b, t, o) {
    MOVES.sit(b, t, { seed: o.seed, h: 0.165 });
    leg(b, 'L', 0.9, 1.0, 0.3);
    leg(b, 'R', 0.9, 1.0, 0.3);
    const a = t * PI * 0.5;
    arm(b, 'L', 2.4 + 0.25 * sin(a), 0.2, 0.3);
    arm(b, 'R', 2.4 - 0.25 * sin(a), 0.2, 0.3);
    b.chest.rz = 0.1 * sin(a);
    b.head.rx = -0.2;
  },
  carries(b, t, o) {
    raised(b, t, { ...o, k: 0.2, arms: 0 });
    reach(b, 'L', 0.044, 0.29, 0.075, { out: 1, down: 1, back: 0 });
    reach(b, 'R', -0.044, 0.29, 0.075, { out: 1, down: 1, back: 0 });
  },
};
const PHONE = {
    foreR: (k, b) => {
      k.box(0.036, 0.07, 0.005, { at: [-0.05, 0.198, 0.014], rot: [1.2, 0, 0], kind: 'skin', color: 'ink', snow: 0, ...b });
      k.box(0.031, 0.062, 0.002, { at: [-0.05, 0.2, 0.0105], rot: [1.2, 0, 0], kind: 'neon', color: 'moon', bevel: 0, snow: 0, ...b });
    },
  },
  HAT = {
    foreR: (k, b) => k.lathe([[0.062, 0.006], [0.034, 0], [0.028, 0.04], [0, 0.044]], { at: [-0.066, 0.165, 0.01], rot: [2.6, 0, 0.2], seg: 16, crease: 0.9, two: true, kind: 'cloth', color: 'canvasDark', snow: 0, ...b }), // prettier-ignore
  };
/** Where a figure of the band has to be when it sings to the far seats: s 0 at the microphone, 1 at the tip of the tongue */
const walk = (s) => [sin(s * 9) * 0.03 * s, -0.655 + (TIP[1] + 0.655 - 0.02) * s];

// ---- the crowd -------------------------------------------------------------------------------------
function crowded() {
  const R = rng('music:floor'),
    free = (x, z) => {
      if (z < -0.5 || z > 1.32 || hypot(x, z) > 1.5) return false;
      if (abs(x) < 0.19 && z < 0.1) return false; // the tongue
      if (hypot(x - TIP[0], z - TIP[1]) < 0.3) return false;
      if (abs(x) < 0.36 && z > 0.92) return false; // the desk
      return ROW.every(([a, b]) => hypot(x - a, z - b) > 0.1) && hypot(x - HIGH[0], z - HIGH[1]) > 0.12;
    },
    all = [];
  for (let i = 0; i < 5000 && all.length < 150; i++) {
    const x = (R() - 0.5) * 3,
      z = -0.5 + 1.85 * R() ** 1.35,
      gap = 0.108 + 0.05 * max(0, z + 0.1);
    if (!free(x, z) || all.some((p) => hypot(p.x - x, p.z - z) < gap)) continue;
    // those along the tongue look at its tip, those behind at the stage
    const to = z < 0.1 && abs(x) < 0.75 ? [0, z - 0.25] : [0, -0.45];
    all.push({ x, z, h: atan2(to[0] - x, to[1] - z) + (R() - 0.5) * 0.3, energy: 0.45 + 0.55 * R(), arms: R() ** 0.7 });
  }
  return all;
}

export default {
  id: 'music',
  house: 0.05,
  crowd: 0.97,
  rise: true,
  board: ['TONIGHT', 'THE BLOCK', 'HEATERS'],
  sound: [['crowd.murmur', 0.45]],
  ink: 1024,

  write(ctx) {
    ctx.ink.region('drumhead', 256, 256, (c, { w, h }) => {
      c.fillStyle = css('felt');
      c.fillRect(0, 0, w, h);
      c.strokeStyle = css('signal');
      c.lineWidth = 9;
      c.beginPath();
      c.arc(w / 2, h / 2, w * 0.44, 0, TAU);
      c.stroke();
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = css('ink');
      for (const [s, y, hi] of [
        ['THE', 0.27, 0.1],
        ['BLOCK', 0.44, 0.22],
        ['HEATERS', 0.64, 0.19],
      ]) {
        // prettier-ignore
        fitText(c, s, w * 0.74, h * hi, SHOW);
        c.fillText(s, w / 2, h * y);
      }
      // the plug that hangs out of every bonnet
      c.strokeStyle = css('signal');
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(w * 0.33, h * 0.79);
      c.bezierCurveTo(w * 0.45, h * 0.9, w * 0.5, h * 0.74, w * 0.62, h * 0.81);
      c.stroke();
      c.fillStyle = css('signal');
      c.fillRect(w * 0.61, h * 0.775, w * 0.06, h * 0.06);
      c.fillRect(w * 0.665, h * 0.785, w * 0.03, h * 0.012);
      c.fillRect(w * 0.665, h * 0.815, w * 0.03, h * 0.012);
    });
    ctx.ink.region('sign', 512, 256, (c, { w, h }) => {
      c.fillStyle = '#e8dcc4';
      c.fillRect(0, 0, w, h);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#b3131a';
      fitText(c, 'PLAY THE ONE', w * 0.9, h * 0.42, HAND, 700);
      c.fillText('PLAY THE ONE', w / 2, h * 0.3);
      c.fillStyle = '#191512';
      fitText(c, 'about the TRUCK', w * 0.9, h * 0.42, HAND, 700);
      c.fillText('about the TRUCK', w / 2, h * 0.7);
    });
    ctx.ink.region('setlist', 160, 224, (c, { w, h }) => {
      c.fillStyle = '#f3eee2';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d1a18';
      c.textBaseline = 'middle';
      [
        'PLUG IN YOUR TRUCK',
        'MITTENS ON A STRING',
        'EIGHTH AVENUE',
        '(talk about the weather)',
        'CHINOOK HEADACHE',
        'the one about the truck',
        'the one about the truck',
        '  again',
      ].forEach((s, i) => {
        // prettier-ignore
        fitText(c, s, w * 0.86, h * 0.09, HAND, 700);
        c.fillText(s, w * 0.07, h * (0.09 + i * 0.118));
      });
    });
    // for the band alone, and for whoever has walked round to the back
    ctx.ink.region('back', 512, 160, (c, { w, h }) => {
      c.fillStyle = '#000'; // the light is behind the letters
      c.fillRect(0, 0, w, h);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = css('amber');
      fitText(c, 'IN CASE YOU FORGET', w * 0.6, h * 0.24, SHOW);
      c.fillText('IN CASE YOU FORGET', w / 2, h * 0.24);
      c.fillStyle = css('window');
      fitText(c, 'THIS IS CALGARY', w * 0.92, h * 0.5, SHOW);
      c.fillText('THIS IS CALGARY', w / 2, h * 0.65);
    });
    ctx.ink.region('case', 256, 96, (c, { w, h }) => {
      c.fillStyle = css('ink');
      c.fillRect(0, 0, w, h);
      c.fillStyle = css('felt');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'BLOCK HEATERS', w * 0.9, h * 0.46, SHOW);
      c.fillText('BLOCK HEATERS', w / 2, h * 0.33);
      fitText(c, 'FRAGILE. SO IS THE BASS PLAYER', w * 0.9, h * 0.24, SHOW);
      c.fillText('FRAGILE. SO IS THE BASS PLAYER', w / 2, h * 0.74);
    });
  },

  static(k, ctx) {
    crisp(k);
    const at = (x, z, turn, fn, y = UP) => k.at([x, Y + y, z], [0, turn, 0], fn, INSIDE),
      black = { kind: 'plaster', color: 'ink', snow: 0 },
      tape = { kind: 'skin', color: 'amber', bevel: 0, snow: 0 };
    // black plates over the ice, screwed together
    k.lathe([[1.71, Y], [1.2, Y], [0.6, Y], [0, Y]], { seg: 96, kind: 'skin', color: mix('slate', 'ink', 0.62), rough: 0.4, snow: 0 }); // prettier-ignore
    if (k.d)
      for (let i = -6; i <= 6; i++) {
        const r = Math.sqrt(max(0, 1.7 ** 2 - (i * 0.26) ** 2)) * 2;
        k.box(0.004, 0.001, r, { at: [i * 0.26, Y + 0.0004, 0], ...black, bevel: 0 });
        if (k.d === 2) k.box(r, 0.001, 0.004, { at: [0, Y + 0.0004, i * 0.26], ...black, bevel: 0 });
      }
    // the stage, its tongue, and the riser
    deck(k, -WIDE, WIDE, -1.28, FRONT, UP);
    deck(k, -0.105, 0.105, FRONT - 0.01, TIP[1], UP, { edge: null });
    k.cyl(0.2, 0.2, UP - 0.01, { at: [TIP[0], Y + (UP - 0.01) / 2, TIP[1]], seg: 40, open: true, kind: 'cloth', color: 'ink', snow: 0 });
    k.cyl(0.205, 0.205, 0.012, {
      at: [TIP[0], Y + UP - 0.0055, TIP[1]],
      seg: 48,
      bevel: 0.002,
      kind: 'skin',
      color: 'ink',
      rough: 0.24,
      snow: 0,
    });
    deck(k, -0.22, 0.22, -1.27, -0.98, RISER, { skirt: 'signal' });
    if (k.d) {
      for (const [x, z] of [[-0.42, -0.8], [0.44, -0.82], [-0.72, -0.84], [0.72, -0.8], [0, -0.66]]) for (const q of [0.6, -0.6]) k.box(0.03, 0.001, 0.005, { at: [x, Y + UP + 0.0008, z + 0.02], rot: [0, q, 0], ...tape }); // prettier-ignore
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(0.1, UP - 0.028 * (i + 1), 0.045, { at: [s * (WIDE + 0.055), Y + (UP - 0.028 * (i + 1)) / 2, -0.98 + i * 0.045], ...black, kind: 'metal' }); // prettier-ignore
    }
    // towers left and right, and the truss with the line of the roof
    for (const s of [-1, 1]) {
      truss(k, [s * 1.1, Y + 0.02, -0.8], [s * 1.1, Y + SADDLE(1.1) + 0.02, -0.8], { w: 0.06 });
      k.box(0.13, 0.02, 0.13, { at: [s * 1.1, Y + 0.01, -0.8], kind: 'metal', color: 'iron', snow: 0 });
      truss(k, [s * 0.86, Y + 0.02, -1.36], [s * 0.86, Y + 1.12, -1.36], { w: 0.045 });
      flown(k, [s * 1.0, Y + 0.92, -0.62], -s * 0.16, 8, { w: 0.13 });
      spot(k, s * 0.86, -0.6, 0, () => {
        woofer(k, { w: 0.2, h: 0.14, d: 0.15 });
        k.at([s * -0.215, 0, 0], () => woofer(k, { w: 0.2, h: 0.14, d: 0.15 }));
      });
    }
    bent(k, (t) => [(t - 0.5) * 2.2, Y + SADDLE((t - 0.5) * 2.2) + 0.02, -0.8], [6, 10, 16][k.d], { w: 0.056 });
    bent(k, (t) => [(t - 0.5) * 1.72, Y + 1.12 - 0.05 * sin(t * PI), -1.36], [2, 4, 6][k.d], { w: 0.045 });
    for (const p of HEADS) mover(k, p);
    // what holds the wall of light, for the seats behind it
    for (let i = -3; i <= 3; i++) {
      const a = PI + i * 0.19;
      k.box(0.27, 0.8, 0.02, { at: [sin(a) * 1.455, Y + 0.62, cos(a) * 1.455], rot: [0, a, 0], bevel: 0.004, ...black });
      if (k.d)
        k.box(0.012, 0.86, 0.03, {
          at: [sin(a + 0.095) * 1.475, Y + 0.6, cos(a + 0.095) * 1.475],
          rot: [0, a, 0],
          kind: 'metal',
          color: 'silver',
          bevel: 0,
          snow: 0,
        });
    }
    k.at([0, Y + 0.68, -1.512], [0, PI, 0], () => {
      k.box(0.98, 0.32, 0.022, { bevel: 0.004, ...black });
      k.quad(0.94, 0.294, { at: [0, 0, 0.0118], kind: 'neon', color: 0x8a857c, snow: 0, ink: ctx.ink.region('back') });
      for (const [x, y, w, t] of [[0, 0.152, 0.96, 0.016], [0, -0.152, 0.96, 0.016], [0.475, 0, 0.016, 0.3], [-0.475, 0, 0.016, 0.3]]) k.box(w, t, 0.006, { at: [x, y, 0.013], bevel: 0, ...black }); // prettier-ignore
      if (k.d === 2) for (let i = 0; i < 44; i++) {
        const u = (i / 44) * 2.6, // once round the frame: along the top, down, back, and up
          [x, y] = u < 0.98 ? [u, 0] : u < 1.3 ? [0.98, u - 0.98] : u < 2.28 ? [2.28 - u, 0.32] : [0, 2.6 - u];
        k.ball(0.0075, { at: [0.98 * (x - 0.49), 0.95 * (0.16 - y), 0.018], sub: 1, kind: 'neon', color: 'lantern', snow: 0 });
      }
    }); // prettier-ignore
    // what they play on
    k.at([0, Y + RISER, -1.2], null, () => drums(k, { color: 'signal', ink: ctx.ink.region('drumhead') }), INSIDE);
    at(-0.42, -1.06, 0, () => amp(k, { w: 0.17, h: 0.15, cloth: 'canvas' }));
    at(-0.42, -1.06, 0, () => k.at([0, 0.152, 0], null, () => amp(k, { w: 0.17, h: 0.06, cloth: 'ink' })));
    at(0.46, -1.06, 0, () => amp(k, { w: 0.15, h: 0.24, color: 'ink', cloth: 'slate' }));
    at(-0.7, -1.02, 0.1, () => amp(k, { w: 0.14, h: 0.12, color: 'canvasDark', cloth: 'wine' }));
    for (const [x, z, h] of [[0, -0.655, 0.335], [-0.42, -0.77, 0.33], [0.62, -1.06, 0.325]]) at(x, z, 0, () => stand(k, { h })); // prettier-ignore
    for (const [x, turn] of [[-0.24, 0.2], [0.24, -0.2], [-0.58, 0.3], [0.58, -0.3]]) at(x, FRONT + 0.035, turn + PI, () => k.box(0.12, 0.062, 0.075, { at: [0, 0.026, 0], rot: [0.45, 0, 0], ...black })); // prettier-ignore
    if (k.d) {
      at(0.07, -0.7, 0, () =>
        k.quad(0.05, 0.07, {
          at: [0, 0.0014, 0],
          rot: [-PI / 2, 0, 0.2],
          kind: 'paper',
          color: 'paper',
          snow: 0,
          ink: ctx.ink.region('setlist'),
        }),
      );
      for (const [x, z] of [[-0.05, -0.68], [-0.5, -0.76], [0.36, -0.78]]) at(x, z, 0, () => k.cyl(0.0075, 0.0075, 0.03, { at: [0, 0.015, 0], seg: 8, kind: 'skin', color: 'riverBlue', rough: 0.2, snow: 0 })); // prettier-ignore
      // cables, which are most of a stage
      const R = rng('music:cable');
      for (const [a, b] of [
        [
          [-0.42, -0.8],
          [-0.42, -1.02],
        ],
        [
          [0.44, -0.84],
          [0.46, -1.02],
        ],
        [
          [-0.72, -0.84],
          [-0.7, -0.99],
        ],
        [
          [0, -0.67],
          [-0.3, -0.71],
        ],
        [
          [0.72, -0.82],
          [0.62, -1.05],
        ],
      ]) {
        // prettier-ignore
        const m = Array.from({ length: 6 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 5 + (i % 5 ? (R() - 0.5) * 0.1 : 0), Y + UP + 0.002, a[1] + ((b[1] - a[1]) * i) / 5 + (i % 5 ? (R() - 0.5) * 0.05 : 0)]);
        k.tube(m, 0.0019, { steps: 22, seg: 5, kind: 'leather', color: 'ink', snow: 0 });
      }
    }
    // the first row has something to lean on
    for (const s of [-1, 1]) {
      spot(k, s * 0.56, -0.555, PI, () => fence(k, 0.78 / INSIDE));
      if (k.d) spot(k, s * 0.165, -0.24, (s * PI) / 2, () => fence(k, 0.56 / INSIDE, { h: 0.12 }));
    }
    // the desk opposite, on a platform of its own
    deck(k, -0.27, 0.27, 1.0, 1.24, 0.035);
    k.at([0, Y + 0.035, 1.1], [0, PI, 0], () => desk(k, { w: 0.5 }), INSIDE);
    spot(k, 0, 0.96, PI, () => fence(k, 1.05, { h: 0.16 }));
    k.box(0.09, 0.012, 0.95, { at: [-1.38, Y + 0.006, 0.05], rot: [0, 0.32, 0], bevel: 0.003, ...tape, color: 'ink' });
    if (k.d)
      for (let i = 0; i < 9; i++)
        k.box(0.092, 0.0125, 0.045, {
          at: [-1.38 + sin(0.32) * (i - 4) * 0.1, Y + 0.0062, 0.05 + cos(0.32) * (i - 4) * 0.1],
          rot: [0, 0.32, 0],
          ...tape,
        });
    // cases, and people who carry them
    for (const [x, z, turn, w, h] of [
      [1.28, -0.5, 0.5, 0.26, 0.17],
      [1.36, -0.32, 1.3, 0.2, 0.2],
      [-1.3, -0.46, -0.7, 0.24, 0.16],
      [0.44, 1.2, 0.3, 0.22, 0.17],
    ])
      // prettier-ignore
      spot(k, x, z, turn, () => {
        flightcase(k, { w, h, d: 0.13 });
        if (k.d) k.quad(w * 0.8, h * 0.5, { at: [0, h * 0.45 + 0.018, 0.0672], kind: 'skin', color: 'ink', snow: 0, ink: ctx.ink.region('case') });
      });
    spot(k, 1.28, -0.5, 0.5, () =>
      soul(k, {
        at: [-0.02, 0.19, 0.02],
        h: 0.4,
        seed: 233,
        as: 'crew',
        hat: 'cap',
        topColor: 'ink',
        move: 'eat',
        o: { h: 0.02 },
        t: 3.4,
        rank: 1,
      }),
    );
    k.at([0, Y + 0.035, 1.1], [0, PI, 0], () => {
      soul(k, { at: [-0.1, 0, -0.09], h: 0.1, seed: 231, as: 'plain', hat: 'cap', hatColor: 'ink', topColor: 'ink', beard: 'full', move: 'work', t: 1.2, rank: 2 });
      soul(k, { at: [0.12, 0, -0.1], h: -0.2, seed: 232, as: 'plain', topColor: 'denim', move: 'lift', t: 2, rank: 1 });
    }, INSIDE); // prettier-ignore
    for (const [x, turn, s] of [[-0.6, 0.15, 234], [0.72, -0.1, 235]]) spot(k, x, -0.635, turn, () => soul(k, { seed: s, as: 'crew', hat: '', topColor: 'amber', legColor: 'ink', move: 'stand', t: s, rank: 1 })); // prettier-ignore
  },

  setup(ctx, h) {
    const people = [
        ...BAND,
        ...ROW.map(([, , what], i) => ({
          seed: 240 + i,
          as: i % 3 ? 'plain' : 'western',
          hands: undefined,
          carry: what === 'phone' ? PHONE : what === 'hat' ? HAT : what === 'sign' ? { tool: (k, b) => {
            k.box(0.3, 0.15, 0.006, { at: [0, 0.5, 0.075], bevel: 0, kind: 'straw', color: 'canvas', snow: 0, ...b });
            for (const s of [1, -1]) k.quad(0.296, 0.146, { at: [0, 0.5, 0.075 + s * 0.0036], rot: [0, s > 0 ? 0 : PI, 0], kind: 'paper', color: 'paper', snow: 0, ink: ctx.ink.region('sign'), ...b });
          } } : undefined, // prettier-ignore
        })),
        { seed: 261, as: 'plain', top: 'shirt', topColor: 'signal', beard: '' },
        { seed: 262, as: 'western', beard: 'full', topColor: 'denim' },
      ].map((p) => {
        const q = faced(p);
        if (q.hands === undefined) delete q.hands;
        return q;
      }),
      TOP = FANS + ROW.length,
      cast = h.folk(people, { faces: 4 }),
      own = people.map((_, i) => ({ seed: (i * 0.618) % 1, hard: 0.6, k: 1, arms: 1 })),
      throng = new Throng(ctx, h, crowded()),
      beams = new Beams(ctx, h, 10, { haze: 0.9 }),
      paper = new Spray(ctx, h, { most: 320, shape: 'flake' }),
      uShow = { value: { x: 0, y: 0, z: 0, w: 0, isVector4: true } },
      uHotA = { value: col('signal').clone() },
      uHotB = { value: col('amber').clone() },
      uBeat = h.own.uBeat;
    const wall = screen(ctx, {
      name: 'music',
      dots: [232, 108],
      bright: 1.7,
      uniforms: { uBeat, uShow, uHotA, uHotB },
      pars: SHOW_PARS,
      show: SHOW_MAIN,
    });
    h.mesh(
      'wall',
      (k) => {
        curved(k, { r: 1.435, a0: PI + 0.62, a1: PI - 0.62, y0: 0.215, y1: 1.02, n: 30 });
        for (const s of [-1, 1])
          curved(k, { r: 1.47, a0: PI - s * 0.67 + 0.03, a1: PI - s * 0.67 - 0.03, y0: 0.13, y1: 0.98, n: 3, part: 0.4 + 0.1 * s });
        // a line of light along the stage and round the tongue
        const y0 = UP - 0.034,
          y1 = UP - 0.02;
        const run = (pts) => {
          for (let i = 0; i + 1 < pts.length; i++) {
            const [a, b] = [pts[i], pts[i + 1]],
              l = hypot(b[0] - a[0], b[1] - a[1]),
              n = [-(b[1] - a[1]) / l, 0, (b[0] - a[0]) / l];
            k.emit({ p: [a[0], Y + y0, a[1], b[0], Y + y0, b[1], b[0], Y + y1, b[1], a[0], Y + y1, a[1]], n: [...n, ...n, ...n, ...n], g: [a[0], 0, b[0], 0, b[0], 1, a[0], 1], i: [0, 1, 2, 0, 2, 3] }, { snow: 0, aux: 1 }); // prettier-ignore
          }
        };
        const e = 0.004;
        run([[-WIDE, FRONT + e], [-0.105 - e, FRONT + e], [-0.105 - e, TIP[1] - 0.16]]); // prettier-ignore
        run(
          Array.from({ length: 25 }, (_, i) => [
            sin(-2.55 + (i / 24) * 5.1) * 0.206 + TIP[0],
            cos(-2.55 + (i / 24) * 5.1) * 0.206 + TIP[1],
          ]),
        );
        run([[0.105 + e, TIP[1] - 0.16], [0.105 + e, FRONT + e], [WIDE, FRONT + e]]); // prettier-ignore
      },
      { material: wall, detail: 2 },
    );

    const follow = h.spot({
        at: [0.35, Y + 1.3, 1.3],
        to: [0, Y + 0.2, -0.65],
        color: 'canvas',
        power: 3,
        angle: 0.1,
        soft: 0.35,
        reach: 5,
      }),
      left = h.spot({
        at: [-0.95, Y + 1.15, -0.1],
        to: [-0.42, Y + UP, -0.98],
        color: 'signal',
        power: 1.6,
        angle: 0.42,
        soft: 0.75,
        reach: 3,
      }),
      right = h.spot({
        at: [0.95, Y + 1.15, -0.1],
        to: [0.42, Y + UP, -0.98],
        color: 'amber',
        power: 1.6,
        angle: 0.42,
        soft: 0.75,
        reach: 3,
      }),
      rim = h.spot({ at: [-0.7, Y + 1.0, -1.05], to: [0.25, Y, 0.35], color: 'signal', power: 1.6, angle: 0.75, soft: 0.9, reach: 3.2 }),
      rim2 = h.spot({ at: [0.7, Y + 1.0, -1.05], to: [-0.25, Y, 0.35], color: 'amber', power: 1.6, angle: 0.75, soft: 0.9, reach: 3.2 }),
      above = h.spot({ at: [0, Y + 1.0, -1.0], to: [0, Y + RISER, -1.16], color: 'canvas', power: 0.8, angle: 0.5, soft: 0.8, reach: 1.8 });

    // ---- the evening ---------------------------------------------------------------------------------
    let song = 0,
      step = 0,
      left0 = PLAN[0][1],
      beats = 0,
      hard = 0,
      arms = 0,
      sway = 0,
      dark = 1, //    before the first chord
      quiet = 0,
      out = 0, //     how far she has gone along the tongue
      wipe = 1,
      wish = -1, //   the song somebody has asked for
      solo = 0, //    seconds that are left of one
      answer = 0, //  the crowd sings the line
      since = 0;
    const R = rng('music:night'),
      tone = (name, u) => u.value.lerp(col(name), 0.05),
      say = (s, o) => h.play(s, o),
      now = () => SONGS[song % SONGS.length];
    const begin = (i) => {
      song = i;
      step = 0;
      left0 = PLAN[0][1];
      const s = uShow.value;
      s.x = s.y;
      s.y = now().scene;
      wipe = 0;
      ctx.dome.board(now().title, 9);
      say('guitar', { at: [-0.4, Y + 0.3, -0.8], gain: 0.8 });
    };
    const next = () => {
      const was = PLAN[step][0];
      step++;
      if (step >= PLAN.length) return begin(wish >= 0 ? wish : (song + 1) % SONGS.length);
      left0 += PLAN[step][1];
      const [name] = PLAN[step];
      if (name === 'chorus' || name === 'last') {
        say('drums', { at: [0, Y + 0.3, -1.1], gain: 0.8 });
        ctx.dome.crowd.cheer(name === 'last' ? 1 : 0.5);
      }
      if (name === 'verse') say('guitar', { at: [-0.4, Y + 0.3, -0.8], gain: 0.6 });
      if (name === 'hush') say('choir', { at: [0, Y + 0.3, 0.3], gain: 0.55 });
      if (name === 'last') shower(150);
      if (name === 'thanks') {
        say('crowd.cheer', { gain: 0.9 });
        say('applause', { gain: 0.7 });
        ctx.dome.crowd.cheer(1);
        ctx.dome.board(['THANK YOU', 'CALGARY'], 7);
        if (was === 'last') shower(90);
      }
    };
    const shower = (n) => {
      for (const x of [-0.7, 0, 0.7])
        paper.burst({ at: [x, Y + 1.02, -0.2 + 0.3 * R()], n: floor(n / 3), go: [0, 0.12, 0.05], spread: 0.35, area: 0.5, color: ['signal', 'felt', 'goldLeaf', 'amber', 'felt'], size: 0.011, life: 5.5, fall: 0.62, drag: 2.4, spin: 7, late: 1.6 }); // prettier-ignore
    };

    const singer = h.touch({
      id: 'dome-singer',
      name: 'The singer',
      meaning: 'Whenever she forgets a line she points the microphone at the crowd. She forgets a lot of lines.',
      at: [0, Y + UP + 0.16, -0.655],
      r: 0.14,
      focus: { dist: 1.7, el: 0.35, az: 0.3 },
      act: () => {
        answer = 3.4;
        say('choir', { at: [0, Y + 0.3, 0.3], gain: 0.8 });
        ctx.dome.crowd.cheer(0.8);
      },
    });
    h.touch({
      id: 'dome-drummer',
      name: 'The drummer',
      meaning: 'Counts to four for a living, and has never once been asked for the change.',
      at: [0, Y + RISER + 0.16, -1.16],
      r: 0.15,
      focus: { dist: 1.6, el: 0.35, az: 0.2 },
      act: () => {
        solo = 4;
        say('drums', { at: [0, Y + 0.3, -1.1], gain: 1 });
      },
    });
    h.touch({
      id: 'dome-sign',
      name: 'A sign in the first row',
      meaning: 'Play the one about the truck. They always do, but one has to ask.',
      at: [ROW[SIGN][0], Y + 0.26, ROW[SIGN][1]],
      r: 0.11,
      focus: { dist: 1.3, el: 0.3, az: PI },
      act: () => {
        if (now().scene !== 3) begin(3);
        shower(60);
        ctx.dome.crowd.cheer(1);
        say('crowd.cheer', { gain: 0.8 });
      },
    });

    const p = { x: 0, y: Y + UP, z: 0, h: 0, t: 0, move: null, o: null, scale: 1, lean: 0, tip: 0 };
    const put = (i, x, z, turn, move, t, y = Y + UP) => {
      p.x = x;
      p.z = z;
      p.y = y;
      p.h = turn;
      p.move = move;
      p.t = t;
      p.o = own[i];
      cast.put(i, p);
    };
    const roam = (b, t, o) => {
      belt(b, t, o);
      if (o.go > 0.05) {
        const a = o.steps * TAU,
          s = sin(a) * 0.5 * o.go;
        leg(b, 'L', s, 0.1 + 0.55 * o.go * max(0, cos(a + 0.5)));
        leg(b, 'R', -s, 0.1 + 0.55 * o.go * max(0, -cos(a + 0.5)));
      }
      if (o.answer > 0.02) {
        // out over the first row with it, and an ear for what comes back
        const k = o.answer;
        reach(b, 'R', -0.03, 0.31 + 0.03 * k, 0.08 + 0.05 * k, { out: 1, down: 0.6, back: 0 });
        reach(b, 'L', 0.075, 0.375, 0.0, { out: 1, down: 0.2, back: 0.4 });
        b.head.ry = -0.35 * k;
      }
    };
    const bowing = (b, t, o) => {
      MOVES.stand(b, t, o);
      const k = 0.5 - 0.5 * cos(min(1, max(0, (o.bow % 5) / 2.6)) * TAU);
      b.chest.rx = 0.95 * k;
      b.head.rx = 0.3 * k;
      arm(b, 'L', 0.35 + 0.5 * k, -0.2 * k, 0.3);
      if (o.bow % 5 > 2.6) arm(b, 'R', 2.4, 0.2, 0.3 + 0.3 * sin(t * 3));
      else arm(b, 'R', 0.2, 0.7 * k, 0.9 * k + 0.2);
    };
    const beam = { at: null, to: [0, 0, 0], color: 'signal', power: 1, angle: 0.075, long: 0 };
    let steps = 0,
      bows = 0;

    return {
      play: begin,
      enter() {
        dark = 1;
        since = 0;
        begin(floor(R() * 3));
        uShow.value.x = uShow.value.y;
        wipe = 1;
        ctx.dome.board(['TONIGHT', 'THE BLOCK', 'HEATERS'], 8);
        say('crowd.cheer', { gain: 0.5 });
      },
      tap(q) {
        if (q[2] > FRONT + 0.05 && hypot(q[0], q[2]) > 1.35) return false; // the edge of the floor belongs to the Dome
        answer = max(answer, 2.2);
        ctx.dome.crowd.cheer(0.6);
        say('whoop', { at: q, gain: 0.7 });
        paper.burst({
          at: [q[0], Y + 0.25, q[2]],
          n: 14,
          go: [0, 0.7, 0],
          spread: 0.25,
          color: ['signal', 'felt', 'goldLeaf'],
          size: 0.009,
          life: 2.6,
          fall: 0.9,
          drag: 1.6,
          spin: 7,
        });
        return true;
      },
      update(dt, t) {
        const calm = ctx.calm,
          s = now(),
          [part, , H, A, S] = PLAN[step],
          soft = 1 - Math.exp(-dt * 2.2);
        since += dt;
        beats += (dt * s.bpm * (calm ? 0.6 : 1)) / 60;
        left0 -= (dt * s.bpm * (calm ? 0.6 : 1)) / 60;
        if (left0 <= 0) next();
        dark += ((since < 1.3 ? 1 : 0) - dark) * min(1, dt * (since < 1.3 ? 20 : 5));
        solo = max(0, solo - dt);
        answer = max(0, answer - dt);
        const light = 1 - dark;
        hard += ((solo ? 1 : H) * (calm ? 0.55 : 1) - hard) * soft;
        arms += (max(A, answer > 0 ? 1 : 0) - arms) * soft;
        sway += (S - sway) * soft;
        quiet += ((part === 'hush' ? 1 : 0) - quiet) * soft;
        wipe = min(1, wipe + dt / 1.6);
        uShow.value.z = wipe;
        uShow.value.w = quiet * 0.9;
        tone(s.a, uHotA);
        tone(s.b, uHotB);
        uBeat.value.set(beats, hard, arms, max(sway, part === 'thanks' ? 0.3 : 0));
        const kick = abs(cos(beats * PI)) ** 5 * hard;

        // she walks out to the people when the chorus comes, and back for the quiet part
        const goal = part === 'chorus' || part === 'last' || part === 'thanks' ? 1 : 0,
          d = max(-dt * 0.17, min(dt * 0.17, goal - out));
        out += d;
        const go = abs(d) > dt * 0.05 ? 1 : 0,
          me = own[SINGER];
        steps += go * dt * 1.35;
        me.steps = steps;
        me.go = (me.go ?? 0) + (go - (me.go ?? 0)) * min(1, dt * 6);
        me.answer = min(1, answer * 1.2);
        me.hard = 0.3 + 0.7 * hard;
        bows = part === 'thanks' ? bows + dt : 0;
        const [x, z] = walk(out),
          face = go ? (goal ? 0 : PI) : 0.45 * sin(t * 0.23) * out;
        me.turn = (me.turn ?? 0) + (face - (me.turn ?? 0)) * min(1, dt * 5);
        const seen = (i, xx, zz, turn, move) => {
          own[i].hard = 0.25 + 0.75 * hard;
          own[i].bow = bows + i * 0.12;
          put(i, xx, zz, turn, bows && i !== DRUMS ? bowing : move, beats, Y + UP);
        };
        me.bow = bows;
        put(SINGER, x, z, me.turn, bows > 0 && !go ? bowing : part === 'hush' && !go ? croonAt : roam, beats);
        h.follow(singer, x, Y + UP + 0.16, z);
        seen(LEAD, -0.42 + 0.03 * sin(t * 0.19), -0.83 + (solo ? 0 : 0.03 * sin(t * 0.13)), 0.15 * sin(t * 0.21), strum);
        seen(BASS, 0.44 + 0.03 * sin(t * 0.17 + 2), -0.86, -0.25 + 0.2 * sin(t * 0.16 + 1), strum);
        seen(RHYTHM, -0.72, -0.85, 0.25 + 0.15 * sin(t * 0.15 + 3), strum);
        seen(FIDDLE, 0.72 + 0.04 * sin(t * 0.21), -0.82 + 0.03 * sin(t * 0.33), -0.35 + 0.25 * sin(t * 0.2), bow);
        own[DRUMS].hard = solo ? 1.3 : 0.2 + 0.8 * hard;
        put(DRUMS, 0, -1.2, 0, drum, solo ? beats + 30.2 : beats, Y + RISER);
        for (const i of [CHOIR, CHOIR + 1]) {
          own[i].hard = hard;
          put(i, 0.56 + (i - CHOIR) * 0.12, -1.09, -0.15 - (i - CHOIR) * 0.2, bows ? bowing : swing2, beats);
        }
        // the first row
        const wild = 0.25 + 0.75 * hard;
        for (let i = 0; i < ROW.length; i++) {
          const [a, b, what] = ROW[i],
            j = FANS + i,
            o = own[j];
          o.k = wild * (0.6 + 0.4 * o.seed);
          o.arms = min(1, arms * (0.55 + 0.6 * o.seed));
          const to = b > -0.4 ? [0, min(0, b)] : [a * 0.4, -0.8];
          put(j, a, b, atan2(to[0] - a, to[1] - b), FANMOVES[quiet > 0.6 && what !== 'sign' && what !== 'phone' ? 'arms' : what], beats, Y);
        }
        const turn = atan2(-HIGH[0], -0.4 - HIGH[1]);
        put(TOP + 1, HIGH[0], HIGH[1], turn, FANMOVES.carries, beats, Y);
        put(
          TOP,
          HIGH[0] - sin(turn) * 0.008,
          HIGH[1] - cos(turn) * 0.008,
          turn,
          FANMOVES.shoulders,
          beats,
          Y + 0.315 * INSIDE - 0.02 * INSIDE,
        );
        throng.update();
        paper.update();

        // ---- lamps ---------------------------------------------------------------------------------
        const slow = calm ? 0.4 : 1,
          front = max(hard, min(1, bows * 1.5)); // nobody bows in the dark
        follow.set({ to: [x, Y + UP + 0.12, z], power: light * (0.62 + 0.2 * quiet), angle: 0.085 });
        left.set({ color: s.a, power: light * (0.8 + 1.0 * front) * (1 - 0.75 * quiet) });
        right.set({ color: s.b, power: light * (0.8 + 0.85 * front) * (1 - 0.75 * quiet) });
        rim.set({ color: s.a, power: light * (0.4 + 0.85 * hard + 0.4 * kick) * (1 - 0.6 * quiet) });
        rim2.set({ color: s.b, power: light * (0.4 + 0.75 * hard + 0.4 * kick) * (1 - 0.6 * quiet) });
        above.set({ power: light * (0.2 + 0.18 * hard + (solo ? 0.22 : 0)) * (1 - 0.5 * quiet) });
        for (let i = 0; i < 8; i++) {
          const e = i - 3.5,
            w = beats * slow,
            fan = part === 'chorus' || part === 'last',
            q = fan ? 0.5 + 0.5 * sin(w * PI * 0.25 + (i % 2) * PI * 0.5) : 0.5 + 0.5 * sin(w * PI * 0.0625),
            xx = HEADS[i][0] + e * (fan ? 0.12 + 0.34 * q : 0.22 - 0.4 * q) + 0.12 * sin(w * 0.4 + i),
            zz = fan ? 0.15 + 0.85 * (0.5 + 0.5 * sin(w * PI * 0.125 + i * 0.8)) : 0.35 + 0.3 * sin(w * 0.2 + i * 0.4);
          beam.at = HEADS[i];
          beam.to[0] = xx * (1 - quiet) + x * quiet;
          beam.to[1] = Y;
          beam.to[2] = zz * (1 - quiet) + z * quiet;
          beam.color = i % 2 ? s.b : s.a;
          beam.angle = 0.055 + 0.02 * q;
          beam.power = light * (0.35 + 1.15 * hard + 0.5 * kick) * (1 - 0.72 * quiet);
          beams.set(i, beam);
        }
        beam.color = 'canvas';
        beam.angle = 0.05;
        for (let i = 8; i < 10; i++) {
          beam.at = i === 8 ? FOLLOW : FOLLOW2;
          beam.to[0] = x;
          beam.to[1] = Y + UP;
          beam.to[2] = z;
          beam.power = light * (0.4 + 0.3 * quiet);
          beams.set(i, beam);
        }
      },
    };
  },
};
const FOLLOW = [0.35, Y + 1.32, 1.3],
  FOLLOW2 = [-0.5, Y + 1.32, 1.25];
/** At the stand again, both hands round it, and very small. */
const croonAt = (b, t, o) => {
  croon(b, t * 0.5, o);
  reach(b, 'L', 0.012, 0.3, 0.075, { out: 0.7, down: 1, back: 0.2 });
  reach(b, 'R', -0.012, 0.318, 0.075, { out: 0.7, down: 1, back: 0.2 });
};
/** Two who sing the second line and do everything together. */
const swing2 = (b, t, o) => {
  const a = t * PI;
  b.hips.x = 0.014 * sin(a);
  b.hips.rz = 0.07 * sin(a);
  leg(b, 'L', 0.1, 0.1 + 0.18 * max(0, sin(a)), 0.07);
  leg(b, 'R', 0.1, 0.1 + 0.18 * max(0, -sin(a)), 0.07);
  const up = floor(t / 4) % 2,
    q = sin(a * 0.5);
  arm(b, 'L', up ? 2.2 + 0.2 * q : 0.45, up ? 0.2 : 0.5 + 0.3 * q, up ? 0.3 : 0.9);
  arm(b, 'R', up ? 0.45 : 0.45, 0.6 - 0.3 * q, 0.9);
  b.head.rx = -0.08;
  b.head.ry = 0.25 * sin(a * 0.25);
};
