// BARREL RACER, an original game for ten riders in two teams: three times round, over the barrels, and hold on to your hat. The numbers are here, the pictures are a
// small shader (screen.js): on the wall one sees them from the side, on the floor from above, and both are the same race.
//
//   const race = new Race(random, { finish(team, who) {}, start() {}, lap(n) {} })        race.step(dt)     race.phase: 'wake' | 'ready' | 'race' | 'win'
//   screen(ctx, { ...picture(race) })
//
// Everything is made of pixels 1/128 of the wall wide. Parts of the mesh: WALL, FLOOR (uv.y four times as long, so that its lamps are square), SEAT (one for each player,
// uv.x counts them) and RIBBON (the names on the fronts of the desks, uv.x + 0 or 2 for the team).
import { DataTexture, NearestFilter, RedFormat, Vector4 } from 'three';

const { min, max, sin, floor } = Math;
export const TEAMS = [
    { name: 'PRAIRIE PIXELS', short: 'PIXELS', color: 0xff3a30 },
    { name: 'BOW RIVER BYTES', short: 'BYTES', color: 0x35b6ff },
  ],
  WALL = 0,
  FLOOR = 0.25,
  SEAT = 0.5,
  RIBBON = 0.75;
const LAPS = 3,
  LAP = 620, // pixels
  PACE = 0.088; // laps in a second

export class Race {
  constructor(random, on = {}) {
    this.r = random;
    this.on = on;
    this.score = [0, 0];
    this.round = 0;
    this.pos = new Float64Array(10);
    this.dash = new Float64Array(10); // somebody has found the button
    this.trip = new Float64Array(10); // and somebody has not found the barrel
    this.seed = Array.from({ length: 10 }, () => random() * 9);
    this.cam = 0;
    this.wake();
  }
  wake() {
    this.go('wake', 5.2);
    this.pos.fill(0);
    this.cam = -70;
  }
  go(phase, long) {
    this.phase = phase;
    this.left = long;
    this.t = 0;
  }
  /** Rider i finds something in the grass. */
  boost(i) {
    this.dash[i] = 2.6;
    this.trip[i] = 0;
  }
  get lap() {
    return min(LAPS, 1 + floor(max(...this.pos)));
  }
  step(dt) {
    const { pos, dash, trip, r } = this;
    this.t += dt;
    this.left -= dt;
    if (this.phase === 'wake' && this.left < 0) this.line();
    else if (this.phase === 'ready' && this.left < 0) {
      this.go('race', 99);
      this.on.start?.();
    } else if (this.phase === 'win' && this.left < 0) this.line();
    const run = this.phase === 'race' ? 1 : 0;
    let first = 0;
    for (let i = 0; i < 10; i++) if (pos[i] > pos[first]) first = i;
    let mean = 0;
    for (let i = 0; i < 10; i++) mean += pos[i] / 10;
    const was = floor(pos[first]);
    for (let i = 0; i < 10; i++) {
      dash[i] = max(0, dash[i] - dt);
      trip[i] = max(0, trip[i] - dt);
      const own =
        1 +
        0.15 * sin(this.t * 0.36 + this.seed[i]) +
        0.05 * sin(this.t * 1.3 + this.seed[i] * 3) +
        (mean - pos[i]) * 0.3 +
        (dash[i] ? 0.22 : 0) -
        (trip[i] ? 0.5 * trip[i] : 0);
      if (run) pos[i] += dt * PACE * own * min(1, 0.25 + this.t * 0.6);
      if (run && r() < dt * 0.018 && this.t > 3) trip[i] = 1;
      if (run && r() < dt * 0.03 && pos[i] < mean) dash[i] = 1.8;
    }
    if (run && floor(pos[first]) > was) {
      if (pos[first] >= LAPS) {
        const team = first < 5 ? 0 : 1;
        this.score[team]++;
        this.team = team;
        this.who = first;
        this.go('win', 10);
        this.on.finish?.(team, first);
      } else this.on.lap?.(this.lap);
    }
    this.leader = first;
    const want = this.phase === 'win' ? this.cam + dt * 30 : pos[first] * LAP - 88 + 6 * sin(this.t * 0.5);
    this.cam += (want - this.cam) * min(1, dt * (this.phase === 'win' ? 1 : 2.4));
  }
  line() {
    if (max(...this.score) > 2) this.score.fill(0);
    this.round++;
    this.pos.fill(0);
    for (let i = 0; i < 10; i++) {
      this.pos[i] = -0.004 * (i % 5) - (i > 4 ? 0.012 : 0);
      this.seed[i] = this.r() * 9;
      this.dash[i] = this.trip[i] = 0;
    }
    this.cam = -88;
    this.go('ready', 3.4);
  }
}

// ---- letters: seven rows of five --------------------------------------------------------------------
const FONT = { A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f', F: '1f10101e101010', G: '0e11101711110f', H: '1111111f111111', I: '0e04040404040e', J: '0702020202120c', K: '11121418141211', L: '1010101010101f', M: '111b1515111111', N: '11111915131111', O: '0e11111111110e', P: '1e11111e101010', Q: '0e11111115120d', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '11111111110a04', W: '1111111515150a', X: '11110a040a1111', Y: '11110a04040404', Z: '1f01020408101f', 0: '0e11131519110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e', 4: '02060a121f0202', 5: '1f101e0101110e', 6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c', '!': '04040404040004', '.': '00000000000c0c', '-': '0000001f000000', '/': '01020204080810' }; // prettier-ignore
const LINES = [
  'BARREL RACER',
  'PRESS START',
  'PIXELS',
  'BYTES',
  'LAP',
  '0123456789',
  'WIN!',
  'READY',
  'GO!',
  'PRAIRIE PIXELS',
  'BOW RIVER BYTES',
  'YEEHAW',
];
function letters() {
  const w = 96,
    h = LINES.length * 8,
    a = new Uint8Array(w * h);
  LINES.forEach((s, line) =>
    [...s].forEach((ch, i) => {
      const g = FONT[ch];
      if (!g) return;
      for (let y = 0; y < 7; y++) {
        const row = parseInt(g.slice(y * 2, y * 2 + 2), 16);
        for (let x = 0; x < 5; x++) if (row & (16 >> x)) a[(line * 8 + y) * w + i * 6 + x] = 255;
      }
    }),
  );
  const t = new DataTexture(a, w, h, RedFormat);
  t.minFilter = t.magFilter = NearestFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
// ---- a horse, its rider and a hat: 1 horse, 2 shirt, 3 hat and face, twelve rows of sixteen. Two beats of a gallop ---------
const HORSE = [
  `..........333...
   ........33333...
   ..........3.....
   .........222.11.
   ........22.21111
   .1..11112211.111
   1.1111111111....
   ..11111111111...
   .1111....1111...
   .11.........11..
   11...........11.
   1.............1.`,
  `................
   ..........333...
   ........33333...
   ..........3..11.
   .........2221111
   .1..11112211.111
   11.1111111111...
   ..11111111111...
   ..111.11111.....
   ...11..111......
   ....111.11......
   ......1..1......`,
].map((s) => s.split('\n').map((r) => [...r.trim()].reduce((n, c, i) => n | ((c === '.' ? 0 : Number(c)) << (30 - 2 * i)), 0) >>> 0)); // prettier-ignore

const PARS = /* glsl */ `
  uniform sampler2D uText; uniform vec4 uRun[10]; uniform vec4 uGame; uniform vec4 uScore; uniform vec3 uTeam0, uTeam1;
  // uRun: laps, trips, dashes.  uGame: camera, phase 0 wake 1 ready 2 race 3 win, seconds of it, lap.  uScore: one, the other, who has won, music
  const uint HORSE[24] = uint[24](${HORSE.flat()
    .map((n) => `${n}u`)
    .join()});
  float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5453); }
  float say(ivec2 p, int line, int from, int n){ return p.x < 0 || p.y < 0 || p.x >= n*6 || p.y > 6 ? 0. : step(.5, texelFetch(uText, ivec2(from*6 + p.x, line*8 + 6 - p.y), 0).r); }
  int horse(ivec2 p, int beat){ return p.x < 0 || p.x > 15 || p.y < 0 || p.y > 11 ? 0 : int((HORSE[beat*12 + 11 - p.y] >> uint(30 - 2*p.x)) & 3u); }
  vec3 team(int i){ return i < 5 ? uTeam0 : uTeam1; }
  vec3 coat(int i){ int k = (i*3 + i/5*2) % 5; return k == 0 ? vec3(.42,.17,.06) : k == 1 ? vec3(.85,.78,.66) : k == 2 ? vec3(.10,.06,.07) : k == 3 ? vec3(.85,.47,.12) : vec3(.55,.30,.20); }
  vec3 ride(int c, int i){ return c == 1 ? coat(i) : c == 2 ? team(i)*1.25 : vec3(1.15,1.,.78); }
  float hills(float x, float s){ return floor(2.5 + 2.5*sin(x*.071 + s) + 1.8*sin(x*.19 + s*3.) + 1.2*sin(x*.43 + s*7.)); }
  /** Prairie, foothills, a sky in stripes, and every lap another hour of the day. */
  vec3 land(ivec2 g, float cam){
    float hour = clamp(uGame.w - 1., 0., 2.), x = float(g.x), y = float(g.y);
    vec3 high = mix(mix(vec3(.05,.30,.62), vec3(.26,.05,.30), min(hour, 1.)), vec3(.012,.018,.09), max(0., hour - 1.)), low = mix(mix(vec3(.55,.80,.85), vec3(1.,.42,.10), min(hour, 1.)), vec3(.10,.09,.32), max(0., hour - 1.));
    float k = (y - 12.)/20., q = floor(k*7. + mod(x + y, 2.)*.5)/7.; vec3 c = mix(low, high, clamp(q, 0., 1.));
    vec2 sun = vec2(98., 24. - 7.*min(hour, 1.) + 6.*max(0., hour - 1.)); float d = length(vec2(x, y) - sun); if (d < 5.6) c = hour > 1.5 ? vec3(.92,.94,1.) : mix(vec3(1.2,1.1,.65), vec3(1.25,.55,.15), min(hour, 1.));
    if (hour > 1.4 && y > 17. && h2(vec2(g)) > .982) c = vec3(.8,.85,1.)*(.4 + .6*h1(x + floor(uTime*1.5)));
    float cl = floor((x + cam*.06)/9.); if (hour < 1.6 && y > 23. + 3.*h1(floor(cl/3.)) && y < 25. + 3.*h1(floor(cl/3.)) + step(.4, h1(cl)) && h1(floor(cl/3.) + 4.) > .45) c = mix(c, vec3(1.), .55);
    float a = 13. + hills(x + cam*.12, 1.); if (y < a) c = mix(high, vec3(.20,.24,.42), .6)*(y > a - 2. && a > 16. ? 1.9 : 1.);
    float b = 11. + .6*hills(x*1.4 + cam*.3, 4.); if (y < b) c = mix(vec3(.10,.22,.10), vec3(.05,.05,.14), hour*.5);
    if (y < 12.) { float w = x + cam, row = floor(y/2.); c = mix(vec3(.62,.36,.14), vec3(.22,.13,.24), hour*.5)*(.72 + .1*mod(row, 2.) + .3*step(.9, h2(vec2(floor((w)/3.), row)))); if (y > 10.5) c *= .5; }
    float post = mod(x + cam*.85, 14.); if (y > 9. && y < 15. && post < 1.5 || (y == 11. || y == 13.)) c = mix(vec3(.95,.9,.8), vec3(.4,.38,.62), hour*.5)*(y > 9. ? 1. : .6);
    return c;
  }
  vec3 pack(ivec2 g, float cam, vec3 c){
    for (int l = 4; l >= 0; l--) {
      int y0 = 1 + l*2 - (l > 2 ? 1 : 0); float off = float(l)*23.;
      float bx = mod(float(g.x) + cam - off, 84.); int by = g.y - y0; if (bx < 5. && by >= 0 && by < 6) c = by == 1 || by == 4 ? vec3(.10,.08,.08) : bx < 1. || bx > 3.5 ? vec3(.55,.20,.05) : vec3(.95,.45,.10);
      for (int s = 0; s < 2; s++) {
        int i = l + s*5; vec4 u = uRun[i]; float w = u.x*${LAP.toFixed(1)}, x = floor(w - cam);
        float d = abs(mod(w + 10. - off + 42., 84.) - 42.), hop = floor(9.*max(0., 1. - d*d/169.)); if (u.y > 0.) hop = 0.;
        ivec2 p = ivec2(g.x - int(x), g.y - y0 - int(hop)); if (p.x < -1 || p.x > 16 || p.y < -int(hop) || p.y > 12) continue;
        if (u.y > 0. && fract(uTime*2.) > .5) continue;
        int beat = hop > 0. ? 0 : int(mod(floor(w/9. + float(i)*.4), 2.)), k = horse(p, beat);
        if (k > 0) c = ride(k, i)*(1. - .1*float(l)); else if (horse(p + ivec2(1, 0), beat) + horse(p - ivec2(1, 0), beat) + horse(p + ivec2(0, 1), beat) + horse(p - ivec2(0, 1), beat) > 0) c = vec3(.035, .02, .05); else if (p.y + int(hop) == 0 && p.x > 1 && p.x < 13) c *= .45;
        else if (u.z > 0. && p.x == -1 && p.y > 3 && p.y < 9 && h2(vec2(float(p.y), floor(uTime*3.))) > .4) c = vec3(1.,.8,.3);
      }
    }
    return c;
  }
  vec3 number(ivec2 p, float n, vec3 c, vec3 ink){ return mix(c, ink, say(p, 5, int(n + .5), 1)); }
  vec3 bar(ivec2 g, vec3 c){
    if (g.y > 22) c = mix(c, vec3(.01,.01,.03), g.y == 23 ? .35 : .72); vec3 white = vec3(1.1);
    c = mix(c, uTeam0*1.3, say(g - ivec2(3, 25), 2, 0, 6)); c = number(g - ivec2(42, 25), uScore.x, c, white);
    c = mix(c, uTeam1*1.3, say(g - ivec2(95, 25), 3, 0, 5)); c = number(g - ivec2(86, 25), uScore.y, c, white);
    c = mix(c, white*.8, say(g - ivec2(52, 25), 4, 0, 3)); return number(g - ivec2(72, 25), uGame.w, c, white*.8);
  }
  vec3 wall(vec2 uv){
    ivec2 g = ivec2(floor(uv*vec2(128., 32.))); float ph = uGame.y, t = uGame.z, cam = floor(uGame.x);
    if (ph < .5) { // it wakes up, one panel after another
      float panel = floor(uv.x*16.), on = step(h1(panel + 3.)*1.5, t); vec3 c = vec3(.004,.006,.014);
      if (t < 2.1) return mix(c, vec3(step(mod(panel, 4.), 1.5), step(mod(panel, 3.), .5), step(mod(panel, 2.), .5))*.55*(.6 + .4*step(.3, uv.y)), on);
      c = mix(vec3(.03,.01,.09), vec3(.35,.05,.16), floor((1. - uv.y)*8.)/8.); int x = int(mod(t*26., 170.)) - 24; int k = horse(g - ivec2(x, 1), int(mod(t*5., 2.)));
      if (g.y < 2) c = vec3(.6,.3,.1); if (k > 0) c = ride(k, 2);
      c = mix(c, vec3(1.2,.9,.3), say(g - ivec2(28, 21), 0, 0, 12)); return mix(c, vec3(1.), say(g - ivec2(31, 11), 1, 0, 11)*step(fract(t*1.1), .6));
    }
    vec3 c = pack(g, cam, land(g, cam));
    if (ph > 2.5) { // squares of fire, and a very proud horse
      vec3 w = uScore.z < .5 ? uTeam0 : uTeam1; c *= .22; for (float k = 0.; k < 6.; k++) { float a = t*.6 + k*.37, n = floor(a), f = fract(a); vec2 o = vec2(12. + 104.*h1(n*7. + k), 12. + 16.*h1(n*3. + k*5.)), q = vec2(g) - o; float r = length(q), e = floor(atan(q.y, q.x)*2.6);
        if (abs(r - f*13.) < .9 && h2(vec2(e, n + k)) > .35) c = mix(w, vec3(1.3,1.,.5), h1(k + n))*(1.15 - f); }
      ivec2 p = (g - ivec2(48, 0))/2; int k = g.x < 48 ? 0 : horse(p, int(mod(t*3., 2.))); if (g.y < 1) c = vec3(.5,.3,.1); if (k > 0) c = ride(k, int(uScore.z*5. + 2.5));
      int n = uScore.z < .5 ? 6 : 5; c = mix(c, vec3(1.2), say(g - ivec2(4, 14), uScore.z < .5 ? 2 : 3, 0, n)); return mix(c, vec3(1.25,.9,.25), say(g - ivec2(90, 14), 6, 0, 4)*step(fract(t*1.2), .75));
    }
    c = bar(g, c);
    if (ph < 1.5) { int n = int(ceil(3.4 - t)); if (t < 3.3) { ivec2 p = (g - ivec2(59, 7))/2; if (g.x >= 59 && g.y >= 7) c = mix(c, vec3(1.3,1.1,.5), say(p, 5, clamp(n, 1, 3), 1)); } }
    else if (t < 1.) { ivec2 p = (g - ivec2(47, 7))/2; if (g.x >= 47 && g.y >= 7) c = mix(c, vec3(.5,1.3,.6), say(p, 8, 0, 3)); }
    return c;
  }
  /** The same from above: q -1..1, the doors at the bottom. */
  vec3 ground(vec2 q){
    float ph = uGame.y; vec2 g = (floor(q*46.) + .5)/46.; float r = length(g), a = atan(g.x, g.y); vec3 side = g.x < 0. ? uTeam1 : uTeam0, c = vec3(.006,.008,.02);
    if (r > 1.) return vec3(0.);
    if (ph < .5) return side*(.05 + .5*step(abs(r - fract(uGame.z*.42)), .04));
    if (r > .93) return side*(.25 + .9*step(.6, fract(a*6.3662 + uScore.w*.5)));
    if (r > .47) { c = vec3(.22,.115,.05)*(.62 + .16*step(.5, fract((r - .47)*10.87)) + .3*step(.93, h2(g))); if (abs(a) < .07) c = vec3(.9)*step(.5, fract((floor(g.x*46.) + floor(g.y*46.))*.5));
      for (int l = 0; l < 5; l++) for (int k = 0; k < 7; k++) { float w = (float(k)*84. + float(l)*23.)/${LAP.toFixed(1)}*6.28318; vec2 b = vec2(-sin(w), cos(w))*(.516 + .092*float(l)); if (max(abs(g.x - b.x), abs(g.y - b.y)) < .02) c = vec3(.50,.17,.03); }
      if (ph > 2.5) { float k = fract(uGame.z*.8); c = mix(c, (uScore.z < .5 ? uTeam0 : uTeam1), .75*step(abs(r - .47 - k*.46), .05)); } }
    else { float w = fract(r*5. - uScore.w*.25); c = mix(vec3(.02,.10,.05), side*.35, step(.72, w)*step(.16, r)); if (abs(r - .455) < .022) c = vec3(.9,.85,.7); }
    for (int i = 0; i < 10; i++) { float w = uRun[i].x*6.28318; vec2 b = vec2(-sin(w), cos(w))*(.516 + .092*float(i % 5)), f = vec2(-cos(w), -sin(w)), d = g - b; float u = dot(d, f), v = dot(d, vec2(-f.y, f.x)); if (abs(u) < .085 && abs(v) < .045) c = abs(u) < .062 && abs(v) < .024 ? (abs(u) < .024 ? team(i)*2. : coat(i)*1.6 + .06) : c*.35; }
    return c;
  }
  vec3 seat(vec2 uv, int i){
    ivec2 g = ivec2(floor(uv*vec2(40., 24.))); float ph = uGame.y, cam = uRun[i].x*${LAP.toFixed(1)} - 12.; vec3 c = land(ivec2(g.x + i*7, g.y + 4), cam);
    if (ph < .5) return g.y == 12 && g.x > 6 && float(g.x) < 6. + uGame.z*9. ? vec3(.9) : vec3(.01,.02,.05); if (ph > 2.5) return (i < 5) == (uScore.z < .5) ? mix(team(i), vec3(1.2,1.,.4), step(.5, fract(float(g.x + g.y)*.1 + uGame.z))) : vec3(.05,.06,.12);
    int k = horse(g - ivec2(12, 3), int(mod(floor(uRun[i].x*70.), 2.))); if (k > 0) c = ride(k, i); if (g.y > 21) c = team(i)*.9; return c;
  }
  vec3 ribbon(vec2 uv, int t){ ivec2 g = ivec2(floor(uv*vec2(256., 64.))); int n = t == 0 ? 14 : 15, x = int(mod(float(g.x) + floor(uTime*9.), float(n*6 + 14))); vec3 c = t == 0 ? uTeam0 : uTeam1;
    return uGame.y < .5 && uGame.z < 2. ? c*.03 : mix(c*.16, c*.2 + vec3(1.), say(ivec2(x, g.y - 1), t == 0 ? 9 : 10, 0, n)); }`;
const SHOW = /* glsl */ `
  if (part < .125) return wall(uv); if (part < .375) return ground(vec2(uv.x, uv.y*.25)*2. - 1.);
  if (part < .625) return seat(vec2(fract(uv.x), uv.y), int(floor(uv.x))); return ribbon(vec2(mod(uv.x, 2.), uv.y), uv.x < 2. ? 0 : 1);`;

/** What screen() needs, and update() to be called once a frame. music: beats so far. */
export function picture(race, color) {
  const uRun = { value: Array.from({ length: 10 }, () => new Vector4()) },
    uGame = { value: new Vector4() },
    uScore = { value: new Vector4() },
    text = letters();
  return {
    name: 'pixels',
    dots: [256, 64],
    bright: 1.55,
    pars: PARS,
    show: SHOW,
    uniforms: {
      uText: { value: text },
      uRun,
      uGame,
      uScore,
      uTeam0: { value: color(TEAMS[0].color) },
      uTeam1: { value: color(TEAMS[1].color) },
    },
    update(music) {
      race.pos.forEach((x, i) => uRun.value[i].set(x, race.trip[i], race.dash[i], 0));
      uGame.value.set(race.cam, { wake: 0, ready: 1, race: 2, win: 3 }[race.phase], race.t, race.lap);
      uScore.value.set(race.score[0], race.score[1], race.team ?? 0, music);
    },
    dispose: () => text.dispose(),
  };
}
