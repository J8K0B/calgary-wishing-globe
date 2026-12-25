import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { R } from '../../core/layout.js';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../../core/random.js';
import { Spring } from '../../core/camera/spring.js';
import { dirOf } from '../../core/camera/pose.js';
import { updateRoom } from '../../world/globe/roomlight.js';

// Falling into the little globe, for ever.
//
// The pilot (core/camera/pilot.js) stops a hand's breadth before whatever is looked at. What the visitor asks for beyond that is
// kept here, and the camera goes on toward the little ball by itself: from as far as the desk lies before the big globe to where
// the glass fills the picture. There the little picture and the big world look the same from corner to corner, and the camera
// takes its place before the big globe instead, K times as far away and falling K times as fast. Nobody has moved.
//
// Then it glides on through the big glass toward the midway, where a little globe stands.
const UP = new Vector3(0, 1, 0),
  ZERO = new Vector3();
const LAST = 13, //      nearer than this it goes through in any case
  BY = 0.45, //          from here on to the little one only the dive goes closer
  INTO = Math.log(3); // so near to the next one it glides, inside
const COLLAR = -3.5; // below this the base begins, which only the room has

export class Fall {
  /** front: the heading from which the shelf in the booth can be seen. */
  constructor(ctx, at, K, front = 0.12) {
    this.ctx = ctx;
    this.K = K;
    this.front = front;
    this.hub = new Vector3(...at);
    this.mark = new Vector3();
    this.over = 0;
    this.s = new Spring(0, 11); // e-folds beyond what the pilot grants, wished for and reached: 0 or less
    this.coast = 0;
    this.pull = 0;
    this.soft = 0;
    this.auto = 0; // the glide afterwards; seconds the way on still leads to the booth; what is left of the sharpness of the little picture; a dive nobody steers
    this.look = new Vector3(0, 0, -1);
    this.near = 1;
    this.speed = 0;
    this.count = 0;
    this.gate = 16;
    this.quiet = 0;
    this.m = new Matrix4();
    this.q = new Quaternion();
    this.q1 = new Quaternion();
    this.inset = new Quaternion();
    this.e = new Euler();
    this.a = new Vector3();
    this.b = new Vector3();
    this.c = new Vector3();
    this.p = new Vector3();
    const { pilot } = ctx.rig,
      { turn } = pilot;
    this.pilot = pilot;
    this.zoom = pilot.zoom;
    this.turned = [0, 0];
    pilot.zoom = (dl, anchor) => this.#zoom(dl, anchor);
    // whoever looks elsewhere wants to go elsewhere; two fingers that tremble do not
    pilot.turn = (a, e = 0) => {
      const { turned: t } = this;
      if (this.pull && Math.hypot((t[0] += a), (t[1] += e)) > 0.4) this.pull = 0;
      turn.call(pilot, a, e);
    };
    this.off = ctx.bus.on('crossing', ({ inside }) => {
      if (inside) this.quiet = 0;
    });
  }
  get diving() {
    return this.s.x < -1e-4 || this.over < 0;
  }
  /** Past the point where anybody would stay: it falls by itself now. */
  get falling() {
    return this.over < 0 && this.near * Math.exp(this.over) * this.K < 1.45 * this.gate;
  }

  #zoom(dl, anchor) {
    const { pilot, hub, a } = this;
    let mine = false;
    if (dl > 0) {
      this.coast = this.pull = this.auto = 0;
      if (this.over < 0) {
        const k = Math.min(dl, -this.over);
        this.over += k;
        dl -= k;
        if (dl < 1e-6) return;
      }
    } else if ((mine = this.pull > 0 || this.#meant())) {
      if (this.pull) this.pull = 5;
      anchor = this.mark.copy(hub);
      this.#lead(dl); // the first time as well: whoever comes from above would end up on the awning
    }
    // Down before the shelf the dive takes over. Between the counter and the awning there is a little less room than the pilot asks for, so there he would stand for ever.
    const near = mine && pilot.inside ? a.subVectors(pilot.P, hub).length() : 9,
      down = near < BY && a.y < 0.22 * near;
    if (down) this.over += dl;
    this.zoom.call(pilot, down ? 0 : dl, anchor);
  }
  /** Is the little globe what the visitor is zooming in on, from before the booth? A finger's breadth beside it counts too. Whoever stands beside the booth or high above it has a wall or the roof in between. */
  #meant() {
    const { pilot, hub, front, a, b } = this;
    if (!this.ctx.entered || !pilot.inside || pilot.path) return false;
    a.subVectors(pilot.anchor || pilot.T.x, pilot.P).normalize();
    b.subVectors(hub, pilot.P);
    const along = b.dot(a);
    const flat = Math.hypot(b.x, b.z),
      before = -(b.x * Math.sin(front) + b.z * Math.cos(front)) > 0.7 * flat && -b.y < 0.75 * flat;
    return before && along > 0 && along < 0.8 && b.addScaledVector(a, -along).length() < 0.085;
  }

  /** On the way back to the booth the little globe drifts to the middle of the picture, and the camera round to the side from which the shelf is open: from anywhere else the walls or the roof would stop it. */
  #lead(dl, how = 4) {
    const { pilot, hub, front } = this,
      { goal } = pilot,
      k = 1 - Math.exp(how * dl);
    if (!pilot.inside) return;
    const off = angleDelta(front, goal.az),
      up = clamp(goal.el, 0.1, 0.16);
    goal.T.lerp(hub, k);
    goal.az += (clamp(off, -0.05, 0.05) - off) * k;
    goal.el += (up - goal.el) * k;
  }

  /** After the camera rig has written the camera. */
  update(dt) {
    const { ctx, pilot, s, hub, K, a, b, c, look } = this,
      { camera, engine } = ctx;
    this.pull = Math.max(0, this.pull - dt);
    this.soft = Math.max(0, this.soft - dt / 0.9);
    if (this.soft) camera.userData.aperture *= 1 - this.soft * this.soft * (3 - 2 * this.soft);
    // this glass was passed without a ring
    if (this.quiet) {
      engine.post.look.ripple.amount = 0;
      this.quiet = Math.max(0, this.quiet - dt);
    }
    if (this.coast) this.#glide(dt);
    if (pilot.path) this.pull = 0;
    else if (this.pull && !this.diving) this.#lead(-dt, 2); // without a hand on it, too, the camera turns to where the next one stands
    if (pilot.path || !pilot.inside) this.over = this.auto = 0;
    else if (this.auto) this.over -= this.auto * dt;
    const { gate } = this,
      far = (this.near = a.subVectors(pilot.P, hub).length());
    if (this.falling) this.over -= 0.75 * dt; // the little globe draws one in
    const end = Math.log((LAST - 0.4) / (far * K));
    this.over = Math.max(this.over, end - 0.3); // here it goes through, however few pictures a second there are
    const x0 = s.x,
      most = Math.max(0.6, (pilot.firm ? 9 : 5) - Math.abs(pilot.L.v)) * dt;
    s.step(this.over, dt, pilot.firm ? 30 : 11);
    if (Math.abs(s.x - x0) > most) s.set(x0 + Math.sign(s.x - x0) * most, (Math.sign(s.x - x0) * most) / dt);
    if (s.x < end) s.set(end, s.v);
    if (this.over === 0 && s.x > -1e-4) {
      s.set(0);
      this.speed = 0;
      return;
    }
    this.speed = -(s.v + pilot.L.v);

    // the way: straight at the ball, a little from above, until it stands where the big globe will stand
    const way = Math.min(-1e-3, Math.log(gate / (far * K))),
      t = clamp(s.x / way),
      k = Math.exp(s.x),
      up = Math.asin(clamp(a.y / far, -1, 1)),
      az = Math.atan2(a.x, a.z),
      tall = clamp((1.15 - camera.aspect) / 0.65);
    dirOf(az, lerp(up, clamp(up, 0.16, 0.8), smoothstep(0, 1, t)), b)
      .multiplyScalar(far * k)
      .add(hub); // the eye
    look.subVectors(pilot.T.x, pilot.P).normalize();
    c.copy(hub)
      .addScaledVector(UP, lerp(0.5, 2, tall) / K)
      .sub(b)
      .normalize();
    const w = smoothstep(0, 0.9, t);
    // turn from where the rig looks to there, and keep what else it did to the picture: room for a paper panel, the rocking of a shake
    const { m, q, q1, inset, e } = this,
      { wobble } = ctx,
      turned = pilot.az.x + pilot.sway.az;
    q.setFromRotationMatrix(m.lookAt(pilot.P, pilot.T.x, UP));
    q1.setFromEuler(e.set(wobble.x, wobble.y, wobble.z)).invert();
    inset.copy(q1).multiply(q).invert().multiply(camera.quaternion);
    look.lerp(c, w).normalize();
    q.setFromRotationMatrix(m.lookAt(b, c.copy(b).add(look), UP));
    camera.quaternion.copy(q1).multiply(q).multiply(inset);
    camera.position.copy(b);
    camera.near = clamp(0.3 * (far * k - R / K), 0.002, camera.near);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    q.setFromAxisAngle(UP, angleDelta(turned, Math.atan2(-look.x, -look.z)));
    ctx.roomFrame.quaternion.multiply(q);
    updateRoom(ctx); // the lamp and the window in the glass go round with the visitor
  }

  /** Does the glass fill the picture, from corner to corner? eye: the camera of the little world. */
  fills(eye) {
    const { p, a, ctx } = this,
      { camera } = ctx,
      D = eye.position.length(),
      P = camera.projectionMatrix.elements;
    if (D > 21) return false;
    if (D < LAST) return true;
    for (const x of [-1, 0, 1])
      for (const y of [-1, 1]) {
        a.set(x / P[0], y / P[5], -1)
          .normalize()
          .transformDirection(eye.matrixWorld);
        const h = eye.position.dot(a),
          q = h * h - D * D + R * R * 0.975;
        if (q <= 0) return false;
        if (p.copy(eye.position).addScaledVector(a, -h - Math.sqrt(q)).y < COLLAR) return false;
      }
    return true;
  }
  /** Take the place before the big globe. Called when the last little picture has been taken; the next frame is drawn from there. */
  through(eye) {
    const { ctx, pilot, look, p, a, s, hub } = this,
      v = clamp(this.speed, 0.7, 5);
    this.gate = eye.position.length();
    p.copy(eye.position);
    const d = -p.dot(look);
    a.copy(p).addScaledVector(look, d); // looking at the point of this line nearest to the middle of the globe
    const { pace } = pilot;
    pace.az = pace.el = 0;
    pace.l = -v;
    pace.T.set(0, 0, 0);
    pilot.adopt(
      { T: a, az: angleDelta(0, Math.atan2(-look.x, -look.z)), el: Math.asin(clamp(-look.y, -1, 1)), d, tan: pilot.tan, side: 'out' },
      true,
    );
    pilot.P.copy(p);
    pilot.want.copy(p);
    pilot.wanted.copy(p);
    pilot.detour.set(ZERO);
    pilot.strain = 0;
    pilot.held = pilot.firm && pilot.held;
    pace.was.az = pilot.az.x;
    pace.was.el = pilot.el.x;
    pace.was.l = Math.log(d);
    pace.was.T.copy(a); // a change of place is no speed
    this.over = this.auto = 0;
    s.set(0);
    this.coast = v;
    this.pull = 5;
    this.turned.fill(0);
    this.soft = 1;
    this.quiet = 1.5;
    this.count++;
    this.gate = clamp(this.gate, LAST, 20);
    this.mark.copy(hub);
    ctx.bus.emit('globelet:through', { count: this.count });
  }
  /** Falling on, slower and slower, through the glass and toward the booth. */
  #glide(dt) {
    const { pilot, hub, ctx } = this;
    if (pilot.path || !this.pull) {
      this.coast = 0;
      return;
    }
    this.pull = Math.max(this.pull, 2);
    this.coast = damp(this.coast, 1, 1.1, dt);
    if (pilot.inside && pilot.goal.L < INTO) {
      this.coast = 0;
      return;
    }
    if (pilot.goal.L > pilot.L.x - 0.6) this.zoom.call(pilot, -this.coast * dt * (ctx.calm ? 0.5 : 1), this.mark.copy(hub));
  }
  dispose() {
    this.off?.();
    delete this.pilot.zoom;
    delete this.pilot.turn;
  }
}
