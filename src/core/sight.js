import { Frustum, Matrix4, Sphere, Vector3 } from 'three';

// What does the camera see at this moment, and how sharply? For everybody who decides how finely a thing is drawn, or whether at all.
//
//   const s = sight(ctx);     one object for all, written anew by every call: use it at once
//   s.eye                     where the camera is
//   s.sees(centre, radius)    is any part of this ball in the picture?
//   s.shades(centre, radius)  could its shadow fall into the picture?
//   s.blur(from, to)          of what lies between these two distances: the disc that the lens makes of a point there, its radius in the world. 0: sharp
//   s.goal                    the touchable the visitor flies to, or stands before since; or null
//   front(mesh, ctx)          for a swarm whose list begins with those in the picture: gives a function (some, all) that says how many these are
//
// Nobody can see a detail that is smaller than this disc. So what is near but out of focus may be as plain as what is far away: SOFT says from
// which disc on the finest detail is wasted, and from which one the middle detail. A woodblock print has no lens: there all is sharp.
export const SOFT = { fine: 0.01, middle: 0.06 };
const WIDEST = 0.024; // radius of the widest disc, as a share of the picture (post.js)
const LOW = -3.9; //     no land lies lower

export class Sight {
  constructor() {
    this.frustum = new Frustum();
    this.view = new Matrix4();
    this.eye = new Vector3();
    this.sun = new Vector3(0, 1, 0);
    this.ball = new Sphere();
    this.focus = 10;
    this.lens = this.wide = 0;
    this.close = true;
    this.goal = null;
  }
  look(ctx, camera, focus = ctx.engine?.view.focus ?? 10) {
    const { engine, u } = ctx,
      e = camera.projectionMatrix.elements,
      l = engine?.post?.look;
    if (u?.uSunDir) this.sun.copy(u.uSunDir.value);
    this.close = !(engine?.view.dist >= 9);
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.eye.copy(camera.position);
    this.focus = Math.max(0.1, focus);
    this.lens = l && !(l.woodblock > 0) ? l.aperture * (camera.userData.aperture ?? 1) : 0;
    this.wide = WIDEST * Math.min(1, (1.25 * e[5]) / e[0]) * (2 / e[5]); // the widest disc, one step away
    return this;
  }
  sees(centre, radius) {
    this.ball.center.copy(centre);
    this.ball.radius = radius;
    return this.frustum.intersectsSphere(this.ball);
  }
  /** A shadow runs away from the sun until it meets the land. The map may be two pictures older than what it falls on, hence the margin; from farther away it is drawn too
   *  seldom for that (engine.fitShadow), and most of the land is in the picture anyway. */
  shades(centre, radius) {
    if (!this.close) return true;
    const {
        sun,
        frustum: { planes },
      } = this,
      far = Math.max(0, centre.y + radius - LOW) / Math.max(0.1, sun.y),
      r = -radius - 0.4;
    for (let i = 0; i < 6; i++) {
      const a = planes[i].distanceToPoint(centre);
      if (a < r && a - far * planes[i].normal.dot(sun) < r) return false;
    }
    return true;
  }
  blur(from, to = from) {
    return this.wide * Math.min(from, this.lens * Math.max(0, from - this.focus, this.focus - to));
  }
}

/** What the visitor flies to: the pilot knows. Once there he may walk round it and shift the picture a little by hand, and it is still what he looks at. */
const last = { of: null, d: 0, T: new Vector3() };
export function goalOf(ctx) {
  const p = ctx.systems?.camera?.pilot,
    now = p && (p.path ? p.path.end.follow : p.follow?.of);
  if (now) {
    last.T.copy(p.path ? p.path.end.T : p.T.x);
    if (p.path || now !== last.of) last.d = p.path ? p.path.end.d : p.d;
    return (last.of = now);
  }
  if (!p || p.path || p.d > 1.35 * last.d || p.T.x.distanceTo(last.T) > 0.4 * last.d) last.of = null;
  return last.of;
}
/** Only the first ones are drawn, but only for the camera they were chosen for: the eye of the small globe gets all of them. */
export function front(
  mesh,
  ctx,
  set = (n) => {
    mesh.count = n;
  },
) {
  let some = 0,
    all = 0;
  // a rehearsal (works/rehearsal.js) looks through another layer and wants at least one
  mesh.onBeforeRender = (_, __, c) => {
    if (c === ctx.camera) set(c.layers.mask & 1 ? some : Math.max(1, all));
  };
  mesh.onAfterRender = () => set(all);
  return (n, whole) => {
    some = n;
    set((all = whole));
  };
}
const now = new Sight();
export function sight(ctx, camera = ctx.camera) {
  now.look(ctx, camera).goal = camera === ctx.camera ? goalOf(ctx) : null;
  return now;
}
