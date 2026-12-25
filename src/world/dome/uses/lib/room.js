// One set on the floor of the Dome, with all that belongs to it: its geometry in three details, its people, lamps, touchables, loops and writing. uses.system.js says
// when it comes and goes, and where in the ripple it is. Whatever a set makes with the `ctx` it is given is entered here, so that it is silent and untouchable while the
// set is away, and nothing of it is left when the set is thrown away.
import { Group, HalfFloatType, Matrix4, Mesh, Quaternion, Vector3, WebGLRenderTarget } from 'three';
import { DOME, GROUND } from '../../../../core/layout.js';
import { Ink } from '../../../../core/ink.js';
import { Kit, compose } from '../../../../core/kit.js';
import { col } from '../../../../core/palette.js';
import { narrow, slice } from '../../../../core/slices.js';
import { flags } from '../../../../core/flags.js';
import { FLOOR, toWorld } from '../../shape.js';
import { Cast } from './cast.js';
import { Lamps, SLOPE, WIDE, atHome, materials, own } from './house.js';
import { Plan } from './plan.js';

const AT = Object.freeze({ x: DOME.x, y: GROUND, z: DOME.z, h: DOME.h }),
  MATRIX = compose([AT.x, AT.y, AT.z], [0, AT.h, 0], 1, new Matrix4()),
  TURN = new Quaternion().setFromRotationMatrix(MATRIX),
  MIDDLE = new Vector3(DOME.x, GROUND + FLOOR.y + 0.35, DOME.z),
  LIT = { value: 1 }, // the lamps of the hall burn all day
  LAND = GROUND + 0.1, // the camera aims no lower than this, and stands no lower than AIR (core/camera)
  AIR = GROUND + 0.21,
  NEARER = [1, 0.85, 0.72, 0.6],
  PATIENCE = 2500, // ms a set waits for its shaders at most
  _d = new Vector3();
let stamp = null;

export class Room {
  constructor(ctx, id, forge, { idea, stands, dim }) {
    this.outer = ctx;
    this.id = id;
    this.forge = forge;
    this.stands = () => stands(this);
    this.idea = idea;
    this.dim = (level, seconds) => dim(this, level, seconds);
    this.on = 0; //      0..1: how much of it stands
    this.way = 0; //     how far its ring has run, dir and long: which way and how fast (uses.system.js)
    this.dir = 1;
    this.long = 1;
    this.asked = 0; //   when somebody last wanted it
    this.active = false; // it is on the floor
    this.stood = false; //  it is built
    this.shown = -1;
    this.people = [];
    this.off = []; //    what to undo when it is thrown away
    this.keep = { touch: [], lamps: [], loops: [], steam: [] };
    this.others = []; // things with a shader of their own, which cannot take part in the ripple
    this.off.push(
      ctx.bus.on('context:restored', () => {
        this.linked = null;
        this.ink?.paintAll();
        if (this.active) this.rehearse();
      }),
    );
    this.plan = new Plan();
    this.own = own(this.plan.texture);
    this.ctx = this.twin(ctx);
    this.lamps = new Lamps(
      this.own,
      (p, out) => out.set(...toWorld(p), out.w),
      (x, y, z, out) => {
        _d.set(x, y, z).applyQuaternion(TURN);
        out.set(_d.x, _d.y, _d.z, out.w);
      },
      col,
    );
  }

  // ---- what a set sees of the world ----------------------------------------------------------------
  twin(ctx) {
    const room = this,
      { keep } = this,
      u = { ...ctx.u, uLamp: LIT, uInk: { value: ctx.u.uInk.value } },
      mat = (this.mat = materials(u, this.own));
    const managed = (list, start) => {
      const it = { start, live: null };
      list.push(it);
      if (room.heard) it.live = start();
      return it;
    };
    const drop = (list, it) => {
      const i = list.indexOf(it);
      if (i >= 0) list.splice(i, 1);
      it.live?.stop();
      it.live = null;
    };
    return Object.create(ctx, {
      u: { value: u },
      mat: { value: mat },
      // while the year turns, the board belongs to nobody else
      dome: {
        value: Object.create(ctx.dome, {
          board: {
            value: (lines, seconds) =>
              ctx.ceremony?.busy && ctx.ceremony.id === 'changeover' ? undefined : ctx.dome.board(lines, seconds),
          },
        }),
      },
      // room of its own for writing: the atlas of the world is for signs that are always there
      ink: { get: () => room.writing() },
      touch: { value: Object.create(ctx.touch, { add: { value: (t) => room.touch(t) } }) },
      lights: { value: Object.create(ctx.lights, { add: { value: (l) => room.lamp(l) } }) },
      bus: {
        value: {
          on: (name, fn) => {
            const off = ctx.bus.on(name, fn);
            room.off.push(off);
            return off;
          },
          once: (name, fn) => {
            const off = ctx.bus.once(name, fn);
            room.off.push(off);
            return off;
          },
          off: (name, fn) => ctx.bus.off(name, fn),
          emit: (name, d) => ctx.bus.emit(name, d),
        },
      },
      audio: {
        value: Object.create(ctx.audio, {
          play: { value: (name, o) => (room.heard ? ctx.audio.play(name, o) : undefined) },
          loop: {
            value: (name, o = {}) => {
              const now = { gain: 1, ...o },
                it = managed(keep.loops, () => ctx.audio.loop(name, { ...now, gain: now.gain * room.loud }));
              it.gain = () => now.gain;
              return {
                set(p) {
                  Object.assign(now, p);
                  it.live?.set({ ...p, gain: now.gain * room.loud });
                },
                stop: () => drop(keep.loops, it),
              };
            },
          },
        }),
      },
      vapour: {
        value: Object.create(ctx.vapour, {
          plume: {
            value: (o) => {
              const now = { ...o },
                it = managed(keep.steam, () => ctx.vapour.plume({ ...now }));
              return {
                set(p) {
                  Object.assign(now, p);
                  it.live?.set(p);
                },
                stop: () => drop(keep.steam, it),
              };
            },
          },
          puff: { value: (o) => (room.heard ? ctx.vapour.puff(o) : undefined) },
        }),
      },
    });
  }
  /** The atlas of this set, made when it first writes something. */
  writing() {
    if (this.ink) return this.ink;
    const { outer } = this,
      ink = (this.ink = new Ink(outer.renderer, this.ctx.u, this.def?.ink ?? 1024));
    ink.rt.texture.name = `ink:${this.id}`;
    Object.defineProperty(ink, 'fontsReady', { get: () => outer.ink.fontsReady, set() {} });
    this.fonts = outer.ink.fontsReady;
    // letters that came later than the first writing. What is there stays until then, so nothing goes blank in between
    const late = () => {
      for (const id of ink.regions.keys()) ink.paint(id);
    };
    document.fonts?.addEventListener?.('loadingdone', late);
    this.off.push(() => document.fonts?.removeEventListener?.('loadingdone', late));
    return ink;
  }
  /** All its signs, before anybody sees it: one region after another, a few milliseconds of every picture. */
  paint() {
    const { ink } = this;
    if (!ink?.fontsReady || !ink.dirty.size) return Promise.resolve();
    this.fonts = true;
    return this.forge.jobs(
      Array.from(ink.dirty, () => () => this.gone || ink.flush(1)),
      true,
    );
  }
  /** Its shaders. The engine leaves out of the picture whatever has none yet, and then the ice would come after the players. Behind the frost main.js sees to that. */
  link() {
    const { engine, entered } = this.outer;
    if (entered && engine.programs && !engine.lost) this.linked ??= this.compile(); // whoever asks meanwhile waits for the same
    return this.linked;
  }
  async compile() {
    const { engine, renderer, camera, scene } = this.outer,
      { h } = this,
      all = [...Object.values(h.meshes), ...this.people.map((c) => c.bodies?.mesh).filter(Boolean)];
    h.group.traverse((o) => o.material && all.push(o));
    try {
      await engine.alone(() => {
        if (this.gone) return;
        const was = renderer.getRenderTarget();
        renderer.setRenderTarget((stamp ??= new WebGLRenderTarget(8, 8, { type: HalfFloatType }))); // for the screen itself they would be others
        try {
          renderer.compile({ traverse: (f) => all.forEach(f), traverseVisible() {} }, camera, scene);
        } finally {
          renderer.setRenderTarget(was);
        }
      });
      await engine.programs.settled(PATIENCE);
      // each drawn once, unseen: only then has the graphics card really got it
      await this.forge.jobs(
        all.map((o) => () => this.gone || this.upload(o)),
        true,
      );
    } catch (e) {
      console.error(`[uses] the shaders of "${this.id}"`, e); // then they come with its first picture
    }
  }
  /** Everything that has to be there before it comes up. What is there already costs nothing. */
  rehearse() {
    return Promise.all([this.paint(), this.link()]);
  }
  /** Once a frame: what is written anew. */
  write() {
    const { ink } = this;
    if (!ink) return;
    if (!this.fonts && ink.fontsReady) {
      this.fonts = true;
      ink.paintAll();
    }
    ink.flush(flags.still ? 99 : 2);
  }
  /** Can somebody reach in? Through the roof when it is clear; and the harness has none. */
  get open() {
    return this.outer.dome.clearness > 0.5 || !this.outer.systems?.dome;
  }
  touch(t) {
    const o = this.outer.touch.add(t),
      may = o.enabled;
    o.enabled = () => this.stands() && this.open && may();
    o.focus = this.sight(o, t.focus ?? { dist: 3.4, el: 0.7 });
    this.keep.touch.push(o);
    return o;
  }
  /** The floor lies lower than the land, and the camera never aims below the land. So it is told to aim at a point in the air, on the line from the eye to what is meant,
   *  and to focus (`front`) beyond that. o: what is meant, focus: as for any touchable, and what comes out is one too. */
  sight(o, focus) {
    const { rig, camera } = this.outer,
      see = (ctx) => {
        const f = (typeof focus === 'function' ? focus(ctx) : focus) ?? {},
          [x, y, z] = f.aim ?? o.at,
          low = LAND - y,
          near = f.clear ?? Math.max(0.06, o.r) + 0.05,
          narrow = 1 / Math.sqrt(Math.min(1, camera.aspect || 1)), // by so much it steps back on a narrow screen
          { pilot } = rig;
        see.front = f.front;
        if (low <= 0) return f;
        const from = (az, e, dist) => {
          const el = Math.max(e, Math.asin(Math.min(1, (AIR - y) / dist))),
            k = low / Math.sin(el),
            flat = k * Math.cos(el);
          see.front = (f.front ?? 0) - k;
          return { ...f, az, el, aim: [x + Math.sin(az) * flat, LAND, z + Math.cos(az) * flat], dist: Math.max(0.2, dist - k / narrow) };
        };
        const az = f.az ?? rig.state?.az ?? 0,
          el = f.el ?? 0.6,
          dist = f.dist ?? 3;
        let to;
        // where there are seats behind the visitor, nearer is better than round the corner
        for (const s of NEARER) {
          to = from(az, el, dist * s);
          if (!pilot || pilot.free(_d.fromArray(to.aim), to.az, to.el, to.dist * narrow, near)) return to;
        }
        // and if that does not help the pilot looks for another place, and from there it is another line
        to = from(az, el, dist);
        for (let i = 0; i < 3; i++) {
          const p = pilot.settle(_d.fromArray(to.aim), to.az, to.el, to.dist * narrow, { near });
          if (Math.abs(p.az - to.az) + Math.abs(p.el - to.el) < 0.02) break;
          to = from(p.az, p.el, dist);
        }
        return to;
      };
    return see;
  }
  lamp(l) {
    const it = this.outer.lights.add(l);
    it.set({ on: !!this.heard });
    this.keep.lamps.push(it);
    return it;
  }
  handle(def) {
    const room = this,
      group = new Group();
    group.name = `use:${this.id}`;
    MATRIX.decompose(group.position, group.quaternion, group.scale);
    group.visible = false;
    this.outer.scene.add(group);
    group.updateMatrixWorld(true);
    const world = (p, out = new Vector3()) => out.set(p[0], p[1], p[2]).applyMatrix4(MATRIX),
      dir = (p, out = new Vector3()) => out.set(p[0], p[1], p[2]).applyQuaternion(TURN);
    return {
      id: `use:${this.id}`,
      def,
      at: AT,
      matrix: MATRIX,
      group,
      meshes: {},
      geos: {},
      api: {},
      world,
      dir,
      own: this.own,
      idea: this.idea,
      dim: this.dim,
      /** Take the visitor there: at a point of the building, dist, az, el and front as in the focus of a touchable, seconds for the flight. */
      look: (at, { seconds, ...focus }) => {
        const o = { at: world(at).toArray(), r: 0.1 };
        o.focus = room.sight(o, focus);
        return room.outer.rig.focusOn(o, { seconds });
      },
      mesh: (name, fn, o = {}) => {
        const k = new Kit({ detail: o.detail ?? 1, name: `${this.id}:${name}` });
        fn(k);
        const m = new Mesh(k.build(), o.material ?? (o.two ? room.mat.kitTwo : room.mat.kit));
        m.name = `${this.id}:${name}`;
        m.position.set(...(o.at || [0, 0, 0]));
        m.rotation.set(...(o.rot || [0, 0, 0]));
        m.receiveShadow = true;
        (o.parent || group).add(m);
        return m;
      },
      // a getter stays one: touch.js wants to ask again
      touch: (t) =>
        room.touch(
          Object.defineProperties(
            {},
            { ...Object.getOwnPropertyDescriptors(t), at: { value: world(t.at || [0, 0, 0]).toArray(), writable: true, enumerable: true } },
          ),
        ),
      /** What walks about is touched where it is: once a frame, with what h.touch gave back. */
      follow: (o, x, y, z) => {
        _d.set(x, y, z).applyMatrix4(MATRIX);
        o.at[0] = _d.x;
        o.at[1] = _d.y;
        o.at[2] = _d.z;
      },
      lamp: (l) => room.lamp({ ...l, at: world(l.at).toArray() }),
      solid: (s) => {
        const off = this.outer.colliders.add({ ...s, at: world(s.at || [0, 0, 0]).toArray(), h: AT.h + (s.h || 0) });
        room.off.push(off);
        return off;
      },
      spot: (o) => room.lamps.add(o),
      folk: (people, o = {}) => {
        const c = new Cast(room.ctx, {
          name: `${this.id}-${this.people.length}`,
          people,
          material: room.mat.kit,
          patient: this.forge.alone ? null : (jobs, first) => this.forge.jobs(jobs, first),
          ...o,
        });
        this.people.push(c);
        return c;
      },
      undo: (fn) => room.off.push(fn), // when it is thrown away
      play: (name, { at, ...o } = {}) => room.ctx.audio.play(name, { at: at ? toWorld(at) : this.outer.dome.floor, ...o }),
      get on() {
        return room.on;
      },
    };
  }

  // ---- making it -----------------------------------------------------------------------------------
  async build(load) {
    const def = (this.def = (await load()).default),
      h = (this.h = this.handle(def));
    if (def.shine) {
      const c = col(def.shine[0]);
      this.own.uBack.value.set(c.r, c.g, c.b, 0).multiplyScalar(def.shine[1]);
    }
    def.write?.(this.ctx, h);
    const written = this.paint(); // while the worker is busy with the rest
    if (def.static) {
      const near = await this.forge.make(this, 1);
      if (this.gone) return null;
      const far = await this.forge.make(this, 0);
      if (this.gone) return null;
      this.adopt(1, near);
      this.adopt(0, far);
      this.plan.still(near);
    }
    await this.forge.jobs(
      [
        () => {
          if (this.gone) return;
          this.live = def.setup?.(this.ctx, h) ?? null;
          for (const [name, gain = 1, at] of def.sound ?? [])
            this.ctx.audio.loop(name, { at: at ? toWorld(at) : this.outer.dome.floor, gain });
          // whoever has brought a shader of his own
          h.group.traverse((o) => this.greet(o));
        },
      ],
      true,
    );
    await Promise.all(this.people.map((c) => c.ready));
    await written;
    if (this.gone) return null;
    await this.rehearse(); // with what setup() has added
    if (this.gone) return null;
    this.stood = true;
    return this;
  }
  upload(o) {
    try {
      this.outer.engine.rehearsal?.upload(o);
    } catch {
      /* then at its first picture */
    }
  }
  greet(o) {
    if (!o.isMesh && !o.isPoints && !o.isLine) return;
    for (const m of [o.material].flat()) {
      if (m.userData.house) continue;
      if (m.isMeshStandardMaterial && !m.userData.shader && Object.hasOwn(m, 'onBeforeCompile')) atHome(m, this.own);
      else if (!m.uniforms?.uRing && !this.others.includes(o)) this.others.push(o);
    }
  }
  adopt(d, g) {
    const { h } = this;
    if (!g || h.geos[d]) return;
    h.geos[d] = d ? slice(g) : g;
    if (!g.boundingSphere) g.computeBoundingSphere();
    g.boundingSphere.radius += 0.25; // it may jump a little when it comes up
    const m = narrow(new Mesh(g, this.def.two ? this.mat.kitTwo : this.mat.kit), this.outer);
    m.name = `${h.id}:${d}`;
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.visible = false;
    this.outer.scene.add(m);
    h.meshes[d] = m;
    this.upload(m);
  }
  /** The finest detail. Resolves when it is there. */
  refine() {
    if (!this.def?.static || !this.h || this.h.geos[2] || this.gone) return Promise.resolve();
    return (this.refining ??= this.forge
      .make(this, 2)
      .then((g) => {
        if (this.gone || !g) g?.dispose();
        else this.adopt(2, g);
        this.refining = null;
      })
      .catch((e) => console.error(`[uses] "${this.id}" has no finest detail`, e))); // and is not asked for it again
  }
  /** Nobody has looked at it for a while: the finest detail can be made again. */
  coarsen() {
    const { meshes, geos } = this.h ?? {};
    if (!geos?.[2]) return;
    meshes[2].removeFromParent();
    geos[2].dispose();
    delete meshes[2];
    delete geos[2];
    this.shown = -1;
  }

  // ---- coming and going ----------------------------------------------------------------------------
  /** What the set itself wants to do about it. If it stumbles, the rest of the world goes on. */
  ask(what, p) {
    try {
      return this.live?.[what]?.(p);
    } catch (e) {
      console.error(`[uses] "${this.id}" ${what}`, e);
    }
  }
  /** Its lamps, loops and steam. Under a closed roof they rest as well. */
  stir(on) {
    const { lamps, loops, steam } = this.keep;
    this.volume = -1; // how loud, update() says
    for (const l of lamps) l.set({ on });
    for (const list of [loops, steam])
      for (const it of list) {
        if (on) it.live ??= it.start();
        else {
          it.live?.stop();
          it.live = null;
        }
      }
  }
  /** It is the one that shall stand from now on. */
  enter() {
    this.active = true;
    this.heard = true;
    this.show(true);
    this.ask('enter');
  }
  /** Something else is on its way. */
  leave() {
    if (!this.heard) return;
    this.heard = false;
    this.stir(false);
    this.ask('leave');
  }
  /** And has covered it. */
  vanish() {
    this.leave();
    this.active = false;
    this.on = 0;
    this.way = 0;
    this.show(false);
  }
  /** Where it begins and ends: rings from the middle of the floor. */
  place(inner, outer, moves, bounce) {
    this.own.uRing.value.set(inner > 0 ? inner : -1, outer, moves ? 1 : 0, bounce ? 1 : 0);
    this.on = Math.min(1, outer / (WIDE + SLOPE)) * (1 - Math.min(1, inner / WIDE));
    for (const o of this.others) o.visible = !moves;
  }
  /** Can anybody see it? */
  show(on) {
    const seen = on && this.active;
    if (this.h) this.h.group.visible = seen;
    if (this.heard) this.stir(seen);
    if (seen) return;
    this.shown = -1;
    for (const m of Object.values(this.h?.meshes ?? {})) m.visible = false;
    for (const c of this.people) c.show(false);
  }
  /** Which detail: by the distance from the camera, as for any piece. */
  choose() {
    const { camera, quality, engine } = this.outer,
      { meshes, geos } = this.h,
      [near, far] = this.def.lod ?? [2.4, 9],
      bias = quality.s.lodBias ?? 1,
      d = Math.max(0, camera.position.distanceTo(MIDDLE) - 1.25),
      more = this.shown === 2 ? 1.15 : 1,
      full = !flags.still && engine.stats.triangles > quality.s.triangles * 1.2;
    let want = d < near * bias * more && !(full && this.shown !== 2) ? 2 : d < far * bias ? 1 : 0;
    if (want === 2 && !geos[2]) {
      if (flags.still)
        this.adopt(2, this.forge.build(this, 2)); // a picture for the harness is right the first time
      else this.refine();
      if (!geos[2]) want = 1;
    }
    if (want === this.shown) return;
    this.shown = want;
    for (const i in meshes) meshes[i].visible = Number(i) === want;
  }
  get loud() {
    return this.heard ? Math.min(1, this.on * 1.2) : 0;
  }
  update(dt, t) {
    if (this.h.geos[1]) this.choose();
    if (!this.stiff)
      try {
        this.live?.update?.(dt, t, this.on);
      } catch (e) {
        this.stiff = true; // it keeps still from now on, and everything else goes on
        console.error(`[uses] "${this.id}" update`, e);
      }
    let steps = false;
    for (const c of this.people) {
      c.update();
      if (c.moved) steps = true;
    }
    if (steps) {
      this.plan.lift();
      for (const c of this.people) {
        c.moved = false;
        for (let i = 0; i < c.count; i++)
          if (!c.out[i] && c.foot[i * 3 + 2] > 0) this.plan.foot(c.foot[i * 3], c.foot[i * 3 + 1], 0.05, c.foot[i * 3 + 2]);
      }
      this.plan.done();
    }
    const volume = Math.round(this.loud * 12);
    if (volume !== this.volume) {
      this.volume = volume;
      for (const it of this.keep.loops) it.live?.set({ gain: (it.gain() * volume) / 12 });
    }
  }
  tap(p) {
    return this.stands() && !!this.ask('tap', p);
  }

  dispose() {
    if (this.gone) return;
    this.leave();
    this.gone = true;
    this.active = false;
    this.ask('dispose');
    for (const f of this.off) f?.();
    for (const t of this.keep.touch) this.outer.touch.remove(t);
    for (const l of this.keep.lamps) l.remove();
    for (const c of this.people) c.dispose();
    for (const d in this.h?.meshes ?? {}) this.h.meshes[d].removeFromParent();
    for (const d in this.h?.geos ?? {}) this.h.geos[d].dispose();
    this.h?.group.traverse((o) => {
      if (!o.geometry) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) if (!m.userData.house) m.dispose();
    });
    this.h?.group.removeFromParent();
    this.mat.dispose();
    this.plan.dispose();
    if (this.ink) {
      for (const o of this.ink.scene.children) o.geometry.dispose();
      this.ink.rt.dispose();
      this.ink.mat.dispose();
    }
  }
}
