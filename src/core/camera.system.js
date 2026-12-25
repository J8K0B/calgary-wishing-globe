import { Euler, Quaternion, Vector3 } from 'three';
import { R, R_IN } from './layout.js';
import { clamp, damp, smoothstep, angleDelta, DEG } from './random.js';
import { extend } from './services.js';
import { Field } from './camera/field.js';
import { Pilot } from './camera/pilot.js';
import { Aim } from './camera/aim.js';
import { Gestures } from './camera/gestures.js';
import { Keys } from './camera/keys.js';
import { Device } from './camera/device.js';
import { Flight, Track, detour } from './camera/path.js';
import { film } from './camera/tour.js';
import { Spring } from './camera/spring.js';
import { HOME, dirOf, sizeUp, under } from './camera/pose.js';

// The camera rig: what the visitor's hands mean, and the eye that follows them.
//
//   camera/gestures.js, keys.js, device.js   raw input -> meaning
//   camera/pilot.js                          goals, springs, the way through the glass, round and over things
//   camera/field.js                          how far away is the nearest solid thing
//   camera/path.js, tour.js                  flights and the film
//   camera/aim.js                            between the screen and the world, through the glass
// This file joins them, writes the camera, the view and the room, and offers ctx.rig.
//
// Beyond the methods in services.js: rig.state.fov (degrees; set it to choose a lens, null gives it back), focusOn(touchable or id),
// back() (one step out), idle (seconds since a hand last moved), sees([x, y, z]), frame({ top, right, bottom, left } | null) (screen edges covered by something, in CSS
// pixels; the interface's own are known), carryOver(k, from, to) (moves the camera by p -> to + (p - from) * k, unseen).
const Y = new Vector3(0, 1, 0),
  X = new Vector3(1, 0, 0),
  FOOT = new Vector3(0, -8.1, 0),
  FOOT_R = 11.2; // where the globe stands on the desk
const NONE = { top: 0, right: 0, bottom: 0, left: 0 };
const IDLE = 6,
  TURN = 0.032; // left alone for so many seconds, the globe turns by itself, so many radians a second
const PULLED = new Set(['koi', 'bell']); // what a drag takes hold of instead of turning the view

export default {
  id: 'camera',
  order: 1,
  init(ctx) {
    const { engine, bus, camera, view, touch, rig, roomFrame } = ctx,
      canvas = engine.canvas,
      { state } = rig;
    const field = new Field(ctx),
      pilot = new Pilot(ctx, field),
      aim = new Aim(ctx, field),
      { goal } = pilot;
    const fwd = new Vector3(),
      point = new Vector3(),
      v1 = new Vector3(),
      q1 = new Quaternion(),
      e1 = new Euler(),
      pos = new Vector3();
    const at = { x: 0, y: 0, on: false },
      frame = { x: new Spring(0, 5), y: new Spring(0, 5), own: null },
      focus = new Spring(0, 5),
      lens = { want: null, k: new Spring(0, 7) };
    let idle = 0,
      panel = false,
      photo = false,
      touring = false,
      glow = 0,
      pin = null,
      wheeled = { t: -9, x: 0, y: 0 },
      stir = 0,
      stirred = 9,
      time = 0,
      waiting = null,
      turning = 0,
      veil = 0,
      spent = false,
      iris = 1,
      wakes = 0,
      trips = 0,
      keyed = false,
      look = 0,
      quiet = 0,
      told = null,
      keen = false;

    // ---- what is under a finger ------------------------------------------------------------------------------------------
    const uv = (p) => [p.x / aim.w, 1 - p.y / aim.h];
    const probe = (p, exact) => {
      const s = aim.ray(...uv(p)),
        hit = aim.hit(s, exact);
      return { s, hit, touch: aim.touch(s) };
    };
    // place: 'in' the globe, 'base', 'room'
    const payload = (p, exact) => {
      const { s, hit, touch: t } = probe(p, exact);
      return { u: s.u, v: s.v, x: p.x, y: p.y, ray: s.ray.clone(), hit, touch: t, place: s.place };
    };
    /** The point a zoom holds on to: the thing there, else the empty air as far away as what is being looked at. */
    function hold(p) {
      const { s, hit } = probe(p, view.inside && pilot.d < 3);
      if (hit && s.place === 'base' && hit.y > -3.95) {
        const k = Math.min(1, 8.7 / Math.hypot(hit.x, hit.z));
        hit.set(hit.x * k, -3.2, hit.z * k); /* the rim: whoever zooms there means what lies behind it */
      }
      if (hit) {
        if (view.inside) pilot.repivot(hit);
        return hit;
      }
      if (s.place === 'room') return null;
      return s.ray.at(Math.max(0.5, v1.subVectors(pilot.T.x, s.ray.origin).dot(s.ray.direction)), new Vector3());
    }
    const perPixel = () =>
      view.inside
        ? 4.1 / Math.max(620, aim.h) + 0.0006
        : clamp(((2 * pilot.d * pilot.tan) / aim.h / 9) * (1 + 1.4 * (1 - smoothstep(4, 34, pilot.d))), 1e-4, 0.0066); // from outside, the globe follows the finger
    const wake = () => {
      idle = 0;
      wakes++;
      if (touring) pilot.stop();
    };
    // ---- without a pointer: the arrows bring things into the middle of the picture, and there they shimmer ---------------
    /** What stands nearest to the middle and is plain to see. Things that are on no list come first, for nothing else leads there; but not from the desk: one has to go in and look. */
    function amid() {
      const o = frame.own ?? ctx.ui?.inset ?? NONE,
        x = (o.left + aim.w - o.right) / 2,
        y = (o.top + aim.h - o.bottom) / 2,
        wide = 0.3 * Math.min(aim.w, aim.h);
      let best = null,
        score = 1;
      for (const t of touch.list) {
        const p = (view.inside || !t.hidden) && t.enabled() && aim.project(t.at);
        if (!p?.visible) continue;
        const s = Math.hypot(p.x - x, p.y - y) / wide + (t.hidden ? 0 : 0.35);
        if (s < score && aim.plain(t.at, t.r)) {
          best = t;
          score = s;
        }
      }
      return best;
    }
    /** The place of what the keyboard has chosen, for its zoom to hold on to. */
    const grip = () => {
      const t = touch.marked ?? touch.hover;
      if (!t || !under(...t.at)) return null;
      const p = new Vector3(...t.at);
      if (view.inside) pilot.repivot(p);
      return p;
    };
    /** Said once the globe has come to rest: what Enter would touch now. What is on no list keeps its name to itself. */
    function name(t) {
      if (t === told) return;
      const first = !told;
      told = t;
      if (t) ctx.ui.announce(`${t.hidden ? 'Something half hidden' : t.name}.${first || t.hidden ? ' Enter touches it.' : ''}`);
    }

    /** From the desk most answers are too small to see: a puff of snow and a short light say that this was heard, and where. */
    let flare = null;
    function spark([x, y, z]) {
      if (flare && flare.t < 0.45) return;
      /* never more than three times a second */ flare?.light.off();
      const light = ctx.lights.glow();
      flare = light && { light, t: 0, n: engine.pictures ?? 0, x, y, z };
      ctx.snow.burst({ at: [x, y, z], power: 0.9, radius: 0.5 });
    }
    function kindle(dt) {
      if (!flare) return;
      const { light, x, y, z } = flare,
        k = Math.min(
          (flare.t += dt / 0.9),
          ((engine.pictures ?? 0) - flare.n + 0.5) / 3,
        ) /* on a slow machine it waits until it has been seen */,
        e = 2.4 * Math.max(0, Math.sin(k * Math.PI)) ** 1.5;
      if (k >= 1) {
        light.off();
        flare = null;
      } else light.set(x, y + 0.3, z + 0.3, 1.8, e, e * 0.76, e * 0.42);
    }

    const hands = new Gestures(
      canvas,
      {
        press(p) {
          spent = touring;
          wake();
          keyed = false;
          if (!rig.enabled) return;
          if (p.type !== 'mouse' && ctx.entered) {
            const t = probe(p, false).touch;
            if (t) {
              touch.hover = t;
              glow = 0.6;
            }
          }
          pilot.held = true;
          pilot.spin.az = pilot.spin.el = pilot.spin.l = 0;
          canvas.style.cursor = at.on && touch.hover ? 'pointer' : 'grabbing';
        },
        drag(dx, dy) {
          if (!rig.enabled) return;
          if (pilot.path) {
            pilot.stop();
            pilot.held = true;
          }
          if (!dx && !dy) {
            pilot.repivot();
            touch.hover = null;
            keen = false;
          }
          const k = perPixel();
          pilot.turn(-dx * k, dy * k * 0.85);
        },
        release(vx, vy) {
          pilot.held = false;
          canvas.style.cursor = '';
          if (!rig.enabled) return;
          const k = perPixel();
          pilot.throw(-vx * k, vy * k * 0.85);
        },
        flick(speed, vx, vy, shaking) {
          if (!rig.enabled || !ctx.entered || pilot.path || (view.inside && !shaking && speed < 4600)) return false;
          ctx.shake(clamp(0.7 + (speed - 3300) / 9000, 0.7, 1), { how: 'flick' }); // from 0.7 on the snow takes its twenty seconds to settle
          if (!shaking) {
            pilot.held = false;
            canvas.style.cursor = '';
            pilot.throw(-Math.sign(vx) * 0.7, 0);
          }
          return true;
        },
        stir(turns) {
          if (turns * stir < 0) stir *= 0.6;
          stir += turns;
          stirred = 0;
        },
        grasp(mid) {
          wake();
          if (!rig.enabled) return;
          pilot.stop();
          pilot.held = true;
          pilot.anchor = hold(mid);
          keen = true;
        },
        pinch(mid, ratio, dx, dy) {
          if (!rig.enabled) return;
          idle = 0;
          pilot.firm = true;
          pilot.zoom(-Math.log(ratio));
          if (view.inside) pilot.slide(dx, dy, aim.px(pilot.d));
          else if (dx || dy) {
            const k = perPixel();
            pilot.turn(-dx * k, dy * k * 0.6);
          }
        },
        fling(v) {
          if (rig.enabled) pilot.fling(v);
        },
        slide(dx, dy) {
          if (!rig.enabled) return;
          if (view.inside) {
            pilot.stop();
            pilot.slide(dx, dy, aim.px(pilot.d));
          } else this.drag(dx, dy);
        },
        sweep(dx) {
          wake();
          if (!rig.enabled) return;
          pilot.stop();
          pilot.turn(-dx * perPixel() * 0.8, 0);
        },
        wheel(p, l) {
          wake();
          if (!rig.enabled) return;
          pilot.stop();
          pilot.firm = false;
          pilot.spin.l = 0;
          if (time - wheeled.t > 0.35 || Math.hypot(p.x - wheeled.x, p.y - wheeled.y) > 8) {
            pilot.anchor = hold(p);
            keen = true;
            wheeled.x = p.x;
            wheeled.y = p.y;
          }
          wheeled.t = time;
          pilot.zoom(l);
        },
        hover(p) {
          at.on = !!p;
          if (p) {
            keyed = false;
            at.x = p.x;
            at.y = p.y;
            at.moved = true;
            if (idle > 1 && !turning) idle = 1;
          } else if (glow <= 0) touch.hover = null;
        },
        tap(p) {
          if (spent) return; // this one only ended the film
          const o = payload(p, true);
          bus.emit('tap', o);
          if (!ctx.entered) return;
          // for a photographer a touch only means: this, please, sharp
          if (o.touch && !photo) {
            touch.hover = o.touch;
            glow = 0.7;
            touch.activate(o.touch, 'tap');
            if (!view.inside && o.place === 'in' && o.touch.at[1] < 2.6) spark(o.touch.at);
          }
          if (o.hit) {
            pin = { p: o.hit.clone(), t: photo ? 1e9 : 5, from: pilot.P.clone() };
          }
        },
        doubletap(p) {
          if (spent) return;
          const o = payload(p, true);
          bus.emit('doubletap', o);
          if (!ctx.entered || !rig.enabled) return;
          if (o.touch) focusOn(o.touch);
          else if (!ctx.glass.knocking) approach(o);
        },
        twotap() {
          if (rig.enabled && ctx.entered) back();
        },
        // on the glass it is a breath, on a thing a grip; elsewhere just a slow start
        hold(phase, p) {
          idle = 0;
          if (phase === 'start') pilot.held = false;
          const o = payload(p, phase === 'start');
          bus.emit(`hold:${phase}`, o);
          return !o.touch && (view.inside || o.place !== 'in') ? 'loose' : '';
        },
      },
      {
        fogged: (x, y) =>
          view.inside
            ? PULLED.has(touch.hover?.id) && rig.distanceTo(touch.hover.at) < 3.2
            : ctx.glass.fogAt(x / aim.w, 1 - y / aim.h) > 0.3,
      } /* a finger on thin ice rubs it at once, and a hand on the bell rope pulls */,
    );

    const keys = new Keys(ctx, {
      wake,
      turn: (a, e) => {
        if (!rig.enabled) return;
        pilot.stop();
        pilot.turn(a, e);
      },
      zoom: (l, fresh) => {
        if (!rig.enabled) return;
        pilot.stop();
        pilot.firm = false;
        if (fresh) pilot.anchor = l < 0 ? grip() : null;
        pilot.zoom(l);
      },
      // until the mouse moves again
      lead: () => {
        keyed = true;
        at.on = false;
      },
      shake: () => ctx.shake(0.9, { how: 'key' }),
      use: () => {
        const t = touch.marked || touch.hover || amid();
        if (t) touch.activate(t, 'key');
      },
      back: () => back(),
      home: () => {
        wake();
        rig.home();
      },
    });
    const device = new Device(ctx, {
      shake: (s) => {
        if (ctx.entered) ctx.shake(s, { how: 'device' });
      },
    });

    // ---- flights -------------------------------------------------------------------------------------------------------
    /** Fly to a pose. Resolves true on arrival, false when somebody took over. early: that many seconds before it comes to rest, for a move that goes on from there. cut: no flight, the eyes close and open there. */
    function go(to, { seconds, early = 0, cut = false } = {}) {
      idle = 0;
      trips++;
      if (to.side === 'in' && !ctx.entered) return Promise.resolve(false);
      if (cut || blink.to) return blink(to); // the eyes are closing: they open at the newer place
      let flight = new Flight(pilot, to, { seconds, calm: ctx.calm });
      const long = Math.abs(flight.dl) > 1.1 || Math.abs(flight.daz) > 1.4 || flight.up > 0.8 || flight.hits > 2;
      if (ctx.calm && long && seconds == null) return blink(to); // a brief fade is calmer than a long way
      if (flight.hits > 1 && (flight.a.side === 'out' || to.side === 'out')) flight = detour(pilot, to, { seconds, calm: ctx.calm });
      if (Math.max(pilot.foresee(flight), pilot.foresee(flight, 24)) > 0.5) return blink(to); // under a roof there is no straight way out, and from above none in
      flight.until = flight.length - early;
      // held back all the same: then so
      return new Promise((done) => {
        flight.done = (there) => (there && pilot.strain > 0.5 ? blink(to).then(done) : done(there));
        pilot.take(flight);
      });
    }
    /** Close the eyes for a moment and open them there. */
    function blink(to) {
      waiting?.(false);
      pilot.stop();
      return new Promise((done) => {
        waiting = done;
        veil = Math.max(veil, 1e-3);
        blink.to = to;
      });
    }
    function eyelid(dt) {
      if (!veil) return;
      if (blink.to) {
        veil = Math.min(1, veil + dt / 0.28);
        if (veil >= 1) {
          const { to } = blink;
          blink.to = null;
          pilot.adopt(to);
          pilot.P.copy(to.T).addScaledVector(dirOf(to.az, to.el, v1), to.d);
          pilot.detour.set(v1.set(0, 0, 0));
          if (to.follow) pilot.watch(to.follow, to.off);
          frame.jump = true;
        }
      } else {
        veil = Math.max(0, veil - dt / 0.5);
        if (!veil) {
          const f = waiting;
          waiting = null;
          f?.(true);
        }
      }
      engine.post.look.fade = veil * veil * (3 - 2 * veil);
    }

    /** How to look at a touchable: as its author says, else at its front, from as far as its size asks for. */
    function poseOf(t) {
      const f = (typeof t.focus === 'function' ? t.focus(ctx) : t.focus) || {},
        [x, y, z] = f.aim ?? t.at,
        T = new Vector3(x, y, z),
        { lens: l } = pilot,
        now = pilot.where(),
        outside = !under(x, y, z),
        h = ctx.stage.get(t.piece)?.at.h;
      const az =
        f.az ??
        (outside ? (Math.hypot(x, z) > 1 ? Math.atan2(x, z) : now.az) : h != null ? h + clamp(angleDelta(h, now.az), -0.45, 0.45) : now.az);
      const el = f.el ?? (outside ? (y < -8 ? -1.2 : 0.06) : clamp(now.el, 0.1, 0.32)),
        narrow = 1 / Math.sqrt(l.least);
      const D = f.dist ? f.dist * narrow : clamp(sizeUp(Math.max(0.06, t.r), outside ? l.open : l.near, l.least), 0.45, 7);
      const pose = pilot.settle(T, az, el, D, { near: f.clear ?? Math.max(0.06, t.r) + 0.05 });
      return { ...pose, follow: t, off: pose.T.clone().sub(v1.set(...t.at)) };
    }
    function focusOn(t, o) {
      if (typeof t === 'string') t = touch.get(t);
      return t ? go(poseOf(t), o) : Promise.resolve(false);
    }
    /** Double-tap on something that is no touchable: go nearer; on nothing: step back. */
    function approach({ hit }) {
      if (!hit) return back();
      const w = pilot.where(),
        D = view.inside ? pilot.P.distanceTo(hit) * 0.36 : 5.2 / Math.sqrt(pilot.lens.least);
      if (view.inside && D < 0.3) return go(pilot.settle(hit, w.az, Math.max(w.el, 0.15), 2.6));
      return go(pilot.settle(hit, w.az, clamp(w.el, 0.12, 0.9), clamp(D, 0.42, 7)));
    }
    const homePose = (az = pilot.home.az) => ({
      T: pilot.home.T.clone(),
      az,
      el: pilot.home.el,
      d: HOME,
      tan: pilot.lens.open,
      side: 'out',
    });
    /** One step out: whatever is going on, then macro, diorama, desk. */
    function back() {
      wake();
      if (touring || pilot.path) {
        pilot.stop();
        return Promise.resolve(false);
      }
      if (ctx.ui?.panel) {
        ctx.ui.close();
        return Promise.resolve(true);
      }
      if (photo) return Promise.resolve(false);
      if (view.inside && pilot.d < 2.2) {
        const w = pilot.where();
        return go(pilot.settle(pilot.T.x, w.az, Math.max(0.24, w.el), 5));
      }
      if (view.inside || pilot.d < 40) return go(homePose(view.inside ? pilot.home.az : pilot.az.x));
      if (goal.el < -0.05) return go(homePose(pilot.az.x)); // set it down
      return Promise.resolve(false);
    }

    extend(rig, {
      get busy() {
        return pilot.busy || touring || !!veil;
      },
      /** Seconds since the visitor last did anything. */
      get idle() {
        return idle;
      },
      flyTo({ at: a, dist, az, el, seconds, fov, r } = {}) {
        const w = pilot.where(),
          T = a ? new Vector3(...(Array.isArray(a) ? a : a.toArray())) : pilot.T.x.clone(),
          to = pilot.settle(T, az ?? w.az, el ?? w.el, dist ?? pilot.d);
        if (fov) {
          to.tan = Math.tan((fov * DEG) / 2);
          to.lens = true;
        }
        if (a && r) {
          to.follow = { at: T.toArray(), r };
          to.off = to.T.clone().sub(T);
        }
        return go(to, { seconds });
      },
      /** A number that changes whenever a hand or a flight takes the camera. A secret that flew somewhere notes it, and later goes home only if
       *  nobody has taken the camera since: `await rig.flyTo(...)` begins, `const mine = rig.taken`, and at the end `rig.homeIf(mine)`. */
      get taken() {
        return wakes + trips;
      },
      homeIf: (mine) => (mine === wakes + trips && !ctx.walk?.playing ? go(homePose()) : Promise.resolve(false)), // a guided walk flies on from where it is
      home: (o) => go(homePose(), o),
      stop: () => {
        pilot.stop();
      },
      back,
      focusOn,
      /** Through several poses without a halt: [{ at, dist, az, el, seconds, hold, fov, on }]. It flies to the first the best way it can find; the rest is the author's own path, taken as written where there is air. */
      async play(steps = []) {
        const ks = [];
        let t = 0;
        for (const s of steps) {
          const l = ks.at(-1) ?? pilot.pose(),
            T = s.at ? new Vector3(...(Array.isArray(s.at) ? s.at : s.at.toArray())) : l.T.clone(),
            p = pilot.settle(T, s.az ?? l.az, s.el ?? l.el, s.dist ?? l.d, { exact: s.az != null && s.el != null && s.dist != null });
          if (s.fov) {
            p.tan = Math.tan((s.fov * DEG) / 2);
            p.lens = true;
          }
          p.az = l.az + angleDelta(l.az, p.az);
          if (ks.length) t += Math.max(0.2, s.seconds ?? 2);
          ks.push({ ...p, t, on: s.on && (() => s.on(ctx)) });
          if (s.hold) {
            t += s.hold;
            ks.push({ ...p, t, az: p.az + 0.02 * s.hold, d: p.d * Math.exp(-0.015 * s.hold) });
          }
        }
        if (!ks.length) return true;
        if (!(await go(ks[0], { seconds: steps[0].seconds, early: ks.length > 1 ? 0.45 : 0 }))) return false;
        if (ks.length < 2) {
          ks[0].on?.();
          return true;
        }
        return new Promise((done) => {
          const k = new Track(ks);
          k.ahead = true;
          k.done = done;
          pilot.take(k);
        });
      },
      /** The film. Resolves true if it ran to its end. */
      async tour() {
        if (touring) return false;
        touring = true;
        touch.hover = null;
        ctx.ui.hide(true);
        const since = wakes;
        let whole = false;
        await field.whenReady(); // so soon after the start it may have to wait a moment; a touch calls it off even then
        if (since === wakes && ((!view.inside && pilot.d > 30) || (await go(homePose())))) {
          const reel = film(ctx, pilot),
            ran = new Promise((done) => {
              reel.done = done;
            });
          pilot.take(reel);
          whole = await ran;
        }
        touring = false;
        idle = 0;
        ctx.ui.hide(false);
        return whole;
      },
      tilt: (on) => device.tilt(on),
      highlight(id) {
        const t = id == null ? null : typeof id === 'string' ? touch.get(id) : id;
        touch.marked = t || null;
        if (!t || !rig.enabled || !ctx.entered || touring) return;
        idle = 0;
        const p = aim.project(t.at),
          m = 0.12;
        if (p.visible && p.x > aim.w * m && p.x < aim.w * (1 - m) && p.y > aim.h * m && p.y < aim.h * (1 - m) && aim.sees(t.at, t.r + 0.1))
          return;
        const [x, y, z] = t.at;
        if (view.inside && under(x, y, z)) {
          const w = pilot.where();
          go(pilot.settle(new Vector3(x, y, z), w.az, clamp(w.el, 0.12, 0.6), clamp(pilot.d, 1.6, 4.5), { near: t.r + 0.05 }));
          return;
        }
        if (!under(x, y, z)) {
          go({ ...homePose(Math.atan2(x, z)), el: y < -8 ? -1.2 : 0.1 });
          return;
        }
        // from the desk: turn the globe until it is on this side and nothing hides it
        const eye = v1,
          base = Math.atan2(x, z),
          a0 = pilot.az.x;
        let best = null,
          cost = 9;
        for (let i = -7; i <= 7; i++) {
          const az = base + i * 0.16;
          dirOf(az, 0.24, eye).multiplyScalar(HOME).add(pilot.home.T);
          const c = Math.abs(angleDelta(a0, az)) + (aim.sees(t.at, t.r + 0.12, eye) ? 0 : 4) + Math.abs(i) * 0.03;
          if (c < cost) {
            cost = c;
            best = az;
          }
        }
        go({ ...homePose(best), el: 0.24 }, { seconds: 1.4 });
      },
      project: (p) => aim.project(p),
      distanceTo: (p) =>
        Math.hypot(camera.position.x - (p[0] ?? p.x), camera.position.y - (p[1] ?? p.y), camera.position.z - (p[2] ?? p.z)),
      sees: (p, near = 0.2) => aim.sees(p, near),
      plain: (p, r) => aim.plain(p, r),
      /** Things on no list that are plain to see from here, the nearest first. */
      near: () =>
        touch.list
          .filter((t) => view.inside && t.hidden && t.enabled() && aim.plain(t.at, t.r))
          .sort((a, b) => rig.distanceTo(a.at) - rig.distanceTo(b.at)),
      frame(o) {
        frame.own = o;
      },
      carryOver(k, from, to) {
        pilot.carryOver(k, v1.set(...from), fwd.set(...to));
      },
      pilot,
      field,
    });
    Object.defineProperty(state, 'fov', {
      enumerable: true,
      configurable: true,
      get: () => camera.fov,
      set: (f) => {
        lens.want = f == null ? null : Math.tan((clamp(f, 8, 100) * DEG) / 2);
      },
    });

    // ---- the picture ---------------------------------------------------------------------------------------------------
    /** Look at what is in the middle of the picture, or at what was tapped last. */
    function sharpen(dt) {
      const { P, T, d } = pilot,
        far = P.distanceTo(T.x);
      let f = far; // held back behind something, the camera is farther away than it means to be
      if (pin && ((pin.t -= dt) < 0 || pin.from.distanceTo(P) > 0.25 * Math.max(0.4, P.distanceTo(pin.p)) || pilot.path)) {
        if (!photo || pilot.path || pilot.P.distanceTo(pin.from) > 1) pin = null;
      }
      const { path } = pilot,
        on = path ? path.end.follow : pilot.follow?.of,
        to = keen && !path && !on && pilot.anchor && pilot.d < 14 ? aim.project(pilot.anchor) : null;
      if (pin && view.inside) f = v1.subVectors(pin.p, P).dot(fwd);
      else if (to?.visible && Math.abs(to.x / aim.w - 0.5) < 0.4 && Math.abs(to.y / aim.h - 0.5) < 0.4)
        f = v1.subVectors(pilot.anchor, P).dot(fwd); // what the visitor zooms in on
      else if (path?.near) f = far - path.near;
      else if (path?.ahead && field.ready) {
        // walking, one looks a little further than the next step
        const h = field.march(P, v1.subVectors(T.x, P).normalize(), 0.02, far * 8);
        if (h > far && h < Infinity) f = Math.sqrt(far * h);
      } else if ((!path || (on && path.t > path.length * 0.6)) && under(T.x.x, T.x.y, T.x.z)) {
        const h =
            pilot.chasing || !field.ready
              ? Infinity
              : field.march(P, v1.subVectors(T.x, P).normalize(), view.inside ? 0.02 : Math.max(0.02, P.length() - R_IN), far * 3),
          front = on ? (on.focus?.front ?? 0.6 * Math.min(on.r, far)) : 0;
        f = on && !(h > far - 2 * front - 0.1 && h < far + 0.05) ? far - front : h < Infinity ? clamp(h, far * 0.4, far * 2.2) : far; // what can walk away is not in the field of distances
      }
      return d * Math.exp(focus.step(Math.log(Math.max(0.12, f) / d), dt)); // eased as a share of the distance, so it keeps up with any zoom
    }
    const tierOf = (was, d) =>
      d > (was === 'desk' ? 22 : 26) && !view.inside ? 'desk' : d > (was === 'macro' ? 2.6 : 2.2) ? 'diorama' : 'macro';

    function place(dt) {
      const { P, T, d } = pilot,
        w = ctx.wobble,
        r = P.length(),
        { cssW: W, cssH: H } = engine,
        asp = camera.aspect;
      // the lens, unless somebody has chosen one
      const k = lens.k.step(lens.want ? Math.log(lens.want / pilot.tan) : 0, dt),
        tan = pilot.tan * Math.exp(k);
      camera.fov = (2 * Math.atan(tan)) / DEG;
      const inside = r < R * 0.995;
      camera.position.copy(P);
      camera.lookAt(T.x);
      // Paper over part of the screen moves the middle of the picture into what is left of it.
      const o = frame.own ?? ctx.ui?.inset,
        nx = o ? clamp((o.left - o.right) / W, -0.5, 0.5) : 0,
        ny = o ? clamp((o.bottom - o.top) / H, -0.5, 0.5) : 0;
      if (frame.jump) {
        frame.jump = false;
        frame.x.set(nx);
        frame.y.set(ny);
        focus.set(0);
      }
      const a = Math.atan(frame.x.step(touring ? 0 : nx, dt) * tan * asp),
        b = Math.atan(frame.y.step(touring ? 0 : ny, dt) * tan);
      if (Math.abs(a) + Math.abs(b) > 1e-5) {
        camera.rotateY(a);
        camera.rotateX(-b);
      }

      // The room: it goes round with the camera, so the globe seems to turn. Pulled over backwards, the globe leaves the desk
      // and tips, while the desk sinks out of its way and the horizon hardly moves.
      const az = pilot.az.x + pilot.sway.az,
        x = inside ? 0 : Math.max(0, -Math.asin(clamp(pilot.dir.y, -1, 1))),
        tip = (x * x) / (x + 0.12),
        sink = Math.max(0, 8.1 * Math.cos(tip) + FOOT_R * Math.sin(tip) - 8.1) + 0.9 * (1 - Math.exp(-tip * 5));
      roomFrame.quaternion.setFromAxisAngle(Y, az).multiply(q1.setFromAxisAngle(X, tip));
      roomFrame.position.set(0, -sink, 0).applyQuaternion(roomFrame.quaternion);
      // A shake: the globe rocks on its foot. It never moves in world space, so camera and room rock the other way.
      if (w.x || w.y || w.z) {
        q1.setFromEuler(e1.set(w.x, w.y, w.z)).invert();
        const s = smoothstep(R, R + 4, r);
        if (s > 0) {
          pos.copy(P).sub(FOOT).applyQuaternion(q1).add(FOOT);
          camera.position.lerp(pos, s);
        }
        camera.quaternion.premultiply(q1);
        roomFrame.position.sub(FOOT).applyQuaternion(q1).add(FOOT);
        roomFrame.quaternion.premultiply(q1);
      }
      const { lean } = device;
      ctx.gravity
        .set(lean.x * 0.75, -1, -lean.y * 0.6)
        .applyQuaternion(roomFrame.quaternion)
        .normalize();

      camera.getWorldDirection(fwd);
      if (inside !== view.inside) {
        view.inside = inside;
        bus.emit('crossing', { inside });
      }
      const f = sharpen(dt),
        gap = inside ? 0 : Math.max(0, r - R);
      camera.near = inside ? clamp(Math.min(0.05 * f, 0.5 * pilot.air), 0.012, 0.07) : clamp(0.3 * Math.min(gap, pilot.d), 0.012, 3);
      camera.far = inside ? 24 : 260;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      const tier = tierOf(state.tier, d);
      if (tier !== state.tier) {
        const from = state.tier;
        state.tier = view.tier = tier;
        bus.emit('tier', { tier, from });
      }
      state.az = pilot.az.x;
      state.el = Math.asin(clamp(pilot.dir.y, -1, 1));
      state.dist = view.dist = d;
      view.target.copy(T.x);
      view.focus = f;
      iris = damp(iris, pilot.path?.iris ?? 1, 5, dt);
      camera.userData.aperture = iris * Math.min(1, 0.9 / Math.max(0.35, Math.sqrt(f)));
      // shadows: as fine as the view is close, reaching a little beyond what is looked at
      if (inside) {
        view.shadowRadius = clamp(1.2 * f + 0.3, 1.4, 9.6);
        view.shadowCenter.copy(camera.position).addScaledVector(fwd, f * 1.12);
        if (view.shadowRadius > 9) view.shadowCenter.set(0, -1, 0);
      } else {
        view.shadowRadius = 9.6;
        view.shadowCenter.set(0, -1, 0);
      }
    }

    // ---- life ----------------------------------------------------------------------------------------------------------
    const resize = () => pilot.resize(camera.aspect);
    const off = [
      bus.on('resize', resize),
      bus.on('world:built', () => {
        field.build();
      }),
      bus.on('panel', ({ open }) => {
        panel = !!open;
        idle = 0;
      }),
      bus.on('photo', ({ on }) => {
        photo = !!on;
        pin = null;
        if (!on) lens.want = null;
      }),
      // while the frost melts the globe comes closer and turns its best side to the visitor
      bus.on('ready', () => {
        if (!hush)
          pilot.take(
            new Track([
              { ...arrival(), t: 0 },
              { ...homePose(), t: 5 },
            ]),
          );
      }),
      bus.on('entered', () => {
        idle = 0;
        if (ctx.flags.tour) rig.tour();
      }),
    ];
    const hush = ctx.calm || ctx.flags.still || ctx.flags.tour,
      arrival = () => ({ ...homePose(pilot.home.az - 0.55), el: 0.27, d: 53 });
    resize();
    Object.assign(state, { az: goal.az, el: goal.el, dist: HOME, tier: 'desk' });
    pilot.T.set(pilot.home.T);
    goal.T.copy(pilot.home.T);
    if (!hush) pilot.adopt(arrival());

    return {
      pilot,
      aim,
      field,
      hands,
      device,
      update(dt) {
        time += dt;
        idle += dt;
        kindle(dt);
        hands.tick();
        keys.update(dt, view.inside);
        device.update(dt);
        eyelid(dt);
        if (keys.turning) idle = 0;
        pilot.pushed = keys.turning;
        pilot.sway.az = -device.lean.x * 0.1;
        pilot.sway.el = device.lean.y * 0.06;
        // stirring dies away once the hand stops going round
        stirred += dt;
        if (stirred > 0.3) stir = damp(stir, 0, 1.1, dt);
        if (Math.abs(stir) < 0.02) stir = 0;
        ctx.shaker.stir = Math.abs(stir);
        // left alone, the globe turns by itself, and lingers on its best side
        const may =
          idle > IDLE &&
          !ctx.calm &&
          !panel &&
          !photo &&
          !pilot.held &&
          !pilot.path &&
          !view.inside &&
          ctx.entered &&
          pilot.d > 24 &&
          goal.el > -0.05 &&
          rig.enabled &&
          !touch.marked;
        turning = damp(turning, may ? 1 : 0, may ? 0.5 : 6, dt);
        if (turning < 1e-3) turning = 0;
        else goal.az += TURN * turning * (1.5 - Math.cos(goal.az - pilot.home.az)) * dt;
        pilot.update(dt);
        place(dt);
        // what the pointer is near: one look a frame
        if (glow > 0) {
          glow -= dt;
          if (glow <= 0 && !at.on) touch.hover = null;
        }
        if (at.on && !pilot.held && glow <= 0) {
          let t = null;
          if (ctx.entered && !touring && !pilot.path && rig.enabled) {
            const s = aim.ray(at.x / aim.w, 1 - at.y / aim.h);
            aim.hit(s, false, point);
            t = aim.touch(s);
          }
          if (t !== touch.hover) {
            touch.hover = t;
            canvas.style.cursor = t ? 'pointer' : '';
          }
        } else if (keyed && ctx.entered && !touring && rig.enabled) {
          quiet = keys.turning || pilot.path ? 0 : quiet + dt;
          look -= dt;
          if (pilot.path || panel || touch.marked) touch.hover = null;
          else if (look <= 0) {
            look = 0.25;
            touch.hover = amid();
          }
          if (quiet > 0.7 && !pilot.path && document.activeElement === canvas && !touch.marked) name(touch.hover);
        }
      },
      dispose() {
        hands.dispose();
        keys.dispose();
        device.dispose();
        for (const f of off) f?.();
      },
    };
  },
};
